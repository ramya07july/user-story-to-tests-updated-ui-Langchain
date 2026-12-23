import express from 'express'
import { loadEnv } from '../config/env'
import { createModelRegistry } from '../llm/modelRegistry'
import { parseGenerateResponse } from '../llm/responseParser'
import { estimateInputTokens, resolveRoute } from '../services/routingService'
import { executeWithFallback, ExhaustedFallbackError } from '../services/fallbackService'
import { GenerateRequestSchema } from '../schemas'
import { buildLangChainPrompt } from '../prompt'
import { recordAudit } from '../services/auditService'
import { generationDuration, generationRequests } from '../observability/metrics'
import { withConcurrencyLimit } from '../utils/concurrencyLimiter'

export const generateRouter = express.Router()

generateRouter.post('/', async (req: express.Request, res: express.Response): Promise<void> => {
  const startedAt = Date.now()
  const validationResult = GenerateRequestSchema.safeParse(req.body)
  if (!validationResult.success) {
    generationRequests.inc({ status: 'error', provider: 'unknown', fallback: 'false' })
    generationDuration.observe({ status: 'error' }, (Date.now() - startedAt) / 1000)
    res.status(400).json({
      error: `Validation error: ${validationResult.error.message}`
    })
    return
  }

  try {
    const request = validationResult.data
    const prompts = await buildLangChainPrompt(request)
    const env = loadEnv()
    const registry = createModelRegistry(env)
    const decision = resolveRoute(
      request,
      registry.catalog,
      estimateInputTokens(prompts.systemPrompt, prompts.userPrompt)
    )
    const execution = await withConcurrencyLimit(env.LLM_MAX_CONCURRENT_REQUESTS, () =>
      executeWithFallback(
        registry,
        registry.catalog,
        decision,
        prompts.systemPrompt,
        prompts.userPrompt,
        request.allowFallback
      )
    )
    const llmResponse = execution.response
    const parsed = parseGenerateResponse(llmResponse.content)

    res.json({
      ...parsed,
      model: llmResponse.model || execution.model,
      provider: execution.provider,
      routingReason: decision.reason,
      fallbackUsed: execution.fallbackUsed,
      promptTokens: llmResponse.promptTokens,
      completionTokens: llmResponse.completionTokens,
      requestId: (req as any).id
    })
    generationRequests.inc({
      status: 'success',
      provider: execution.provider,
      fallback: String(execution.fallbackUsed)
    })
    generationDuration.observe({ status: 'success' }, (Date.now() - startedAt) / 1000)
    recordAudit({
      requestId: (req as any).id,
      provider: execution.provider,
      model: execution.model,
      complexity: decision.complexity,
      fallbackUsed: execution.fallbackUsed,
      attempts: execution.attempts,
      status: 'success',
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    if (error instanceof ExhaustedFallbackError) {
      const status = error.code === 'RATE_LIMITED' ? 429 : error.code === 'CONTEXT_LIMIT' ? 400 : 503
      generationRequests.inc({ status: 'error', provider: 'unknown', fallback: 'unknown' })
      generationDuration.observe({ status: 'error' }, (Date.now() - startedAt) / 1000)
      recordAudit({
        requestId: (req as any).id,
        status: 'error',
        errorCode: error.code,
        timestamp: new Date().toISOString()
      })
      res.status(status).json({
        error: {
          code: error.code,
          message: error.code === 'ALL_FAILED' ? 'All configured model fallbacks failed' : error.message,
          retryable: error.code !== 'CONTEXT_LIMIT',
          requestId: (req as any).id
        }
      })
      return
    }
    const message = error instanceof Error ? error.message : 'Failed to generate tests'
    const routingError = /unavailable|Context limit|No enabled|preferredProvider|required/i.test(message)
    generationRequests.inc({ status: 'error', provider: 'unknown', fallback: 'unknown' })
    generationDuration.observe({ status: 'error' }, (Date.now() - startedAt) / 1000)
    recordAudit({
      requestId: (req as any).id,
      status: 'error',
      errorCode: routingError ? 'ROUTING_ERROR' : 'INTERNAL_ERROR',
      timestamp: new Date().toISOString()
    })
    res.status(routingError ? 400 : 502).json({
      error: routingError ? message : 'Failed to generate tests from LLM service'
    })
  }
})
