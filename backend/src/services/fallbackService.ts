import { AdapterResult, ChatAdapter, ModelConfig, ProviderName } from '../llm/types'
import { ModelRegistry } from '../llm/modelRegistry'
import { RoutingDecision, Complexity } from './routingService'
import { normalizeProviderError } from '../llm/errorNormalizer'
import { isCircuitOpen, recordFailure, recordSuccess } from '../utils/circuitBreaker'
import { parseGenerateResponse } from '../llm/responseParser'

export interface FallbackExecution {
  response: AdapterResult
  provider: ProviderName
  model: string
  fallbackUsed: boolean
  attempts: number
  lastError?: string
}

export class ExhaustedFallbackError extends Error {
  constructor(public readonly code: 'RATE_LIMITED' | 'CONTEXT_LIMIT' | 'UNAVAILABLE' | 'ALL_FAILED', message: string) {
    super(message)
  }
}

const preferences: Record<Complexity, ProviderName[]> = {
  low: ['groq', 'openai', 'anthropic'],
  medium: ['openai', 'groq', 'anthropic'],
  high: ['anthropic', 'openai', 'groq']
}

function wait(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function executeWithFallback(
  registry: ModelRegistry,
  catalog: ModelConfig[],
  decision: RoutingDecision,
  systemPrompt: string,
  userPrompt: string,
  allowFallback: boolean,
  delayMs = 100
): Promise<FallbackExecution> {
  const orderedProviders = allowFallback
    ? [
        decision.provider,
        ...preferences[decision.complexity].filter(provider => provider !== decision.provider)
      ]
    : [decision.provider]

  let attempts = 0
  let lastErrorCode: ExhaustedFallbackError['code'] = 'ALL_FAILED'
  let lastErrorMessage = 'No provider returned a valid response'

  for (const provider of orderedProviders) {
    if (isCircuitOpen(provider)) continue
    const entry = catalog.find(item => item.provider === provider && item.enabled)
    if (!entry) continue

    let adapter: ChatAdapter
    try {
      adapter = registry.create(provider)
    } catch (error) {
      lastErrorMessage = error instanceof Error ? error.message : lastErrorMessage
      continue
    }

    for (let attempt = 0; attempt < 2; attempt += 1) {
      attempts += 1
      try {
        const response = await adapter.invoke(systemPrompt, userPrompt)
        try {
          parseGenerateResponse(response.content)
        } catch {
          if (attempt === 0) {
            const repair = await adapter.invoke(
              `${systemPrompt}\n\nReturn only valid JSON conforming exactly to the requested schema. The previous response was invalid JSON or did not pass schema validation.`,
              `${userPrompt}\n\nCorrect and return only the JSON object; do not add Markdown or commentary.`
            )
            attempts += 1
            parseGenerateResponse(repair.content)
            recordSuccess(provider)
            return {
              response: repair,
              provider,
              model: entry.model,
              fallbackUsed: provider !== decision.provider,
              attempts
            }
          }
          throw new Error('LLM response failed schema validation')
        }
        recordSuccess(provider)
        return {
          response,
          provider,
          model: entry.model,
          fallbackUsed: provider !== decision.provider,
          attempts
        }
      } catch (error) {
        const normalized = normalizeProviderError(error)
        lastErrorCode = normalized.code === 'RATE_LIMITED' || normalized.code === 'CONTEXT_LIMIT' || normalized.code === 'UNAVAILABLE'
          ? normalized.code
          : 'ALL_FAILED'
        lastErrorMessage = normalized.message

        if (normalized.retryable && attempt === 0) {
          const seconds = normalized.retryAfterSeconds
          await wait(seconds ? seconds * 1000 : delayMs * (attempt + 1))
          continue
        }
        recordFailure(provider)
        break
      }
    }
  }

  throw new ExhaustedFallbackError(lastErrorCode, lastErrorMessage)
}
