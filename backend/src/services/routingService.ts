import { GenerateRequest } from '../schemas'
import { ModelConfig, ProviderName } from '../llm/types'

export type Complexity = 'low' | 'medium' | 'high'

export interface RoutingDecision {
  complexity: Complexity
  provider: ProviderName
  model: string
  reason: string
  estimatedInputTokens: number
}

export function estimateInputTokens(systemPrompt: string, userPrompt: string): number {
  return Math.ceil((systemPrompt.length + userPrompt.length) / 4) + 1000
}

export function scoreComplexity(request: GenerateRequest): Complexity {
  const text = [
    request.storyTitle,
    request.summary,
    request.acceptanceCriteria,
    request.description,
    request.additionalInfo
  ].filter(Boolean).join('\n')
  const criterionCount = request.acceptanceCriteria.split(/\n|;|(?<=\.)/).filter(value => value.trim()).length
  const highSignals = /\b(security|oauth|saml|sso|payment|pci|gdpr|integration|non[- ]functional|performance|concurrency|authorization|encryption|migration)\b/i.test(text)

  if (text.length > 5000 || criterionCount > 12 || highSignals) return 'high'
  if (text.length > 1800 || criterionCount > 5) return 'medium'
  return 'low'
}

export function resolveRoute(
  request: GenerateRequest,
  catalog: ModelConfig[],
  estimatedInputTokens: number
): RoutingDecision {
  const complexity = request.complexityOverride || scoreComplexity(request)
  if (request.routingMode === 'specific') {
    const provider = request.preferredProvider as ProviderName | undefined
    const model = request.preferredModel
    if (!provider) throw new Error('preferredProvider is required for specific routing')
    const entry = catalog.find(item => item.provider === provider && item.enabled && (!model || item.model === model))
    if (!entry) throw new Error(`Specific provider/model is unavailable: ${provider}/${model || 'default'}`)
    if (estimatedInputTokens > entry.maxInputTokens) throw new Error(`Context limit exceeded for ${provider}/${entry.model}`)
    return {
      complexity,
      provider: entry.provider,
      model: entry.model,
      reason: 'Specific provider/model selection',
      estimatedInputTokens
    }
  }

  const preferredByComplexity: Record<Complexity, ProviderName[]> = {
    low: ['groq', 'openai', 'anthropic'],
    medium: ['openai', 'groq', 'anthropic'],
    high: ['anthropic', 'openai', 'groq']
  }

  for (const provider of preferredByComplexity[complexity]) {
    const entry = catalog.find(item => item.provider === provider && item.enabled)
    if (entry && estimatedInputTokens <= entry.maxInputTokens) {
      return {
        complexity,
        provider: entry.provider,
        model: entry.model,
        reason: `Automatic ${complexity} complexity routing`,
        estimatedInputTokens
      }
    }
  }

  throw new Error('No enabled model has sufficient configured context window')
}
