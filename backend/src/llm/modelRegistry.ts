import { Env } from '../config/env'
import { ChatAdapter, ModelConfig, ProviderName } from './types'
import { GroqProvider } from './providers/groqProvider'
import { OpenAiProvider } from './providers/openAiProvider'
import { AnthropicProvider } from './providers/anthropicProvider'

export interface ModelRegistry {
  catalog: ModelConfig[]
  create(provider: ProviderName): ChatAdapter
  isAvailable(provider: ProviderName): boolean
}

export function createModelRegistry(env: Env): ModelRegistry {
  const catalog: ModelConfig[] = [
    {
      id: 'groq-default',
      provider: 'groq',
      model: env.GROQ_MODEL || 'openai/gpt-oss-120b',
      enabled: Boolean(env.GROQ_API_KEY),
      maxInputTokens: 128000
    },
    {
      id: 'openai-default',
      provider: 'openai',
      model: env.OPENAI_MODEL || 'gpt-4o-mini',
      enabled: Boolean(env.OPENAI_API_KEY),
      maxInputTokens: 128000
    },
    {
      id: 'anthropic-default',
      provider: 'anthropic',
      model: env.ANTHROPIC_MODEL || 'claude-sonnet-4-5',
      enabled: Boolean(env.ANTHROPIC_API_KEY),
      maxInputTokens: 200000
    }
  ]

  return {
    catalog,
    isAvailable(provider) {
      return catalog.some(entry => entry.provider === provider && entry.enabled)
    },
    create(provider) {
      const entry = catalog.find(item => item.provider === provider)
      if (!entry) throw new Error(`Unknown provider: ${provider}`)
      if (!entry.enabled) throw new Error(`Provider ${provider} is not configured`)

      if (provider === 'groq') {
        return new GroqProvider({
          apiKey: env.GROQ_API_KEY as string,
          model: entry.model,
          baseUrl: env.GROQ_API_BASE,
          timeoutMs: env.LLM_REQUEST_TIMEOUT_MS
        })
      }
      if (provider === 'openai') {
        return new OpenAiProvider({
          apiKey: env.OPENAI_API_KEY as string,
          model: entry.model,
          timeoutMs: env.LLM_REQUEST_TIMEOUT_MS
        })
      }
      return new AnthropicProvider({
        apiKey: env.ANTHROPIC_API_KEY as string,
        model: entry.model,
        timeoutMs: env.LLM_REQUEST_TIMEOUT_MS
      })
    }
  }
}
