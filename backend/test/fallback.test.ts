import { describe, expect, it } from 'vitest'
import { executeWithFallback } from '../src/services/fallbackService'
import { normalizeProviderError } from '../src/llm/errorNormalizer'
import { resetCircuits, isCircuitOpen, recordFailure } from '../src/utils/circuitBreaker'
import { AdapterResult, ChatAdapter, ModelConfig } from '../src/llm/types'
import { ModelRegistry } from '../src/llm/modelRegistry'

const validContent = JSON.stringify({
  cases: [{
    id: 'TC-001',
    title: 'Valid',
    steps: ['Run'],
    expectedResult: 'Pass',
    category: 'Positive'
  }],
  promptTokens: 1,
  completionTokens: 1
})

const catalog: ModelConfig[] = [
  { id: 'groq', provider: 'groq', model: 'groq-model', enabled: true, maxInputTokens: 128000 },
  { id: 'openai', provider: 'openai', model: 'openai-model', enabled: true, maxInputTokens: 128000 },
  { id: 'anthropic', provider: 'anthropic', model: 'anthropic-model', enabled: true, maxInputTokens: 200000 }
]

function registryWith(adapters: Partial<Record<'groq' | 'openai' | 'anthropic', ChatAdapter>>): ModelRegistry {
  return {
    catalog,
    isAvailable(provider) {
      return Boolean(adapters[provider])
    },
    create(provider) {
      const adapter = adapters[provider]
      if (!adapter) throw new Error(`${provider} unavailable`)
      return adapter
    }
  }
}

describe('fallback resilience', () => {
  it('normalizes 429 responses', () => {
    const normalized = normalizeProviderError(Object.assign(new Error('Too many requests'), { status: 429 }))
    expect(normalized.code).toBe('RATE_LIMITED')
    expect(normalized.retryable).toBe(true)
  })

  it('opens a circuit after repeated provider failures', () => {
    resetCircuits()
    recordFailure('groq')
    recordFailure('groq')
    recordFailure('groq')
    expect(isCircuitOpen('groq')).toBe(true)
  })

  it('falls back after a provider exhausts 429 retries', async () => {
    resetCircuits()
    const groq: ChatAdapter = {
      provider: 'groq',
      model: 'groq-model',
      async invoke(): Promise<AdapterResult> {
        throw Object.assign(new Error('Too many requests'), { status: 429 })
      }
    }
    const openai: ChatAdapter = {
      provider: 'openai',
      model: 'openai-model',
      async invoke(): Promise<AdapterResult> {
        return { content: validContent, model: 'openai-model', promptTokens: 1, completionTokens: 1 }
      }
    }

    const result = await executeWithFallback(
      registryWith({ groq, openai }),
      catalog,
      { complexity: 'low', provider: 'groq', model: 'groq-model', reason: 'test', estimatedInputTokens: 100 },
      'system',
      'user',
      true,
      0
    )

    expect(result.provider).toBe('openai')
    expect(result.fallbackUsed).toBe(true)
  })
})
