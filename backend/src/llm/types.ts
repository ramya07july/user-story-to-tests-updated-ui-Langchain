export type ProviderName = 'groq' | 'openai' | 'anthropic'

export interface ModelConfig {
  id: string
  provider: ProviderName
  model: string
  enabled: boolean
  maxInputTokens: number
}

export interface AdapterResult {
  content: string
  model?: string
  promptTokens: number
  completionTokens: number
}

export interface ChatAdapter {
  readonly provider: ProviderName
  readonly model: string
  invoke(systemPrompt: string, userPrompt: string): Promise<AdapterResult>
}

export function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`LLM request timed out after ${timeoutMs}ms`)), timeoutMs)
    })
  ]).finally(() => clearTimeout(timer))
}
