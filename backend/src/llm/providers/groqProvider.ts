import { ChatGroq } from '@langchain/groq'
import { HumanMessage, SystemMessage } from '@langchain/core/messages'
import { AdapterResult, ChatAdapter, ProviderName, withTimeout } from '../types'

export interface GroqProviderConfig {
  apiKey: string
  model: string
  baseUrl?: string
  timeoutMs?: number
}

export class GroqProvider implements ChatAdapter {
  readonly provider: ProviderName = 'groq'
  readonly model: string
  private readonly chat: ChatGroq
  private readonly timeoutMs: number

  constructor(config: GroqProviderConfig) {
    this.model = config.model
    this.timeoutMs = config.timeoutMs || 60000
    this.chat = new ChatGroq({
      apiKey: config.apiKey,
      model: config.model,
      baseUrl: config.baseUrl,
      temperature: 0.2
    })
  }

  async invoke(systemPrompt: string, userPrompt: string): Promise<AdapterResult> {
    const response = await withTimeout(this.chat.invoke([
      new SystemMessage(systemPrompt),
      new HumanMessage(userPrompt)
    ]), this.timeoutMs)
    const content = typeof response.content === 'string'
      ? response.content
      : JSON.stringify(response.content)
    const usage = (response as any).usage_metadata
    return {
      content,
      model: this.model,
      promptTokens: usage?.input_tokens || 0,
      completionTokens: usage?.output_tokens || 0
    }
  }
}
