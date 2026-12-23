import { ChatAnthropic } from '@langchain/anthropic'
import { HumanMessage, SystemMessage } from '@langchain/core/messages'
import { AdapterResult, ChatAdapter, ProviderName, withTimeout } from '../types'

export interface AnthropicProviderConfig {
  apiKey: string
  model: string
  timeoutMs?: number
}

export class AnthropicProvider implements ChatAdapter {
  readonly provider: ProviderName = 'anthropic'
  readonly model: string
  private readonly chat: ChatAnthropic
  private readonly timeoutMs: number

  constructor(config: AnthropicProviderConfig) {
    this.model = config.model
    this.timeoutMs = config.timeoutMs || 60000
    this.chat = new ChatAnthropic({
      apiKey: config.apiKey,
      model: config.model,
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
