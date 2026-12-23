import { describe, expect, it } from 'vitest'
import { resolveRoute, scoreComplexity } from '../src/services/routingService'
import { ModelConfig } from '../src/llm/types'

const catalog: ModelConfig[] = [
  { id: 'groq', provider: 'groq', model: 'groq-model', enabled: true, maxInputTokens: 128000 },
  { id: 'openai', provider: 'openai', model: 'openai-model', enabled: true, maxInputTokens: 128000 },
  { id: 'anthropic', provider: 'anthropic', model: 'anthropic-model', enabled: true, maxInputTokens: 200000 }
]

describe('complexity routing', () => {
  it('scores short stories as low complexity', () => {
    expect(scoreComplexity({
      storyTitle: 'Reset password',
      acceptanceCriteria: 'The user receives a reset email'
    })).toBe('low')
  })

  it('scores long or security stories as high complexity', () => {
    expect(scoreComplexity({
      storyTitle: 'SAML authorization',
      acceptanceCriteria: 'Security and SSO authorization must be enforced'
    })).toBe('high')
  })

  it('routes low, medium, and high complexity automatically', () => {
    expect(resolveRoute({
      storyTitle: 'Small',
      acceptanceCriteria: 'Works',
      routingMode: 'auto'
    }, catalog, 1000).provider).toBe('groq')

    expect(resolveRoute({
      storyTitle: 'Long',
      acceptanceCriteria: 'One\nTwo\nThree\nFour\nFive\nSix',
      complexityOverride: 'medium',
      routingMode: 'auto'
    }, catalog, 1000).provider).toBe('openai')

    expect(resolveRoute({
      storyTitle: 'Security',
      acceptanceCriteria: 'Encryption and authorization',
      complexityOverride: 'high',
      routingMode: 'auto'
    }, catalog, 1000).provider).toBe('anthropic')
  })

  it('honors an available specific provider', () => {
    const decision = resolveRoute({
      storyTitle: 'Specific',
      acceptanceCriteria: 'Works',
      routingMode: 'specific',
      preferredProvider: 'openai'
    }, catalog, 1000)
    expect(decision.provider).toBe('openai')
  })

  it('rejects a specific unavailable provider', () => {
    expect(() => resolveRoute({
      storyTitle: 'Specific',
      acceptanceCriteria: 'Works',
      routingMode: 'specific',
      preferredProvider: 'openai'
    }, catalog.map(entry => entry.provider === 'openai' ? { ...entry, enabled: false } : entry), 1000))
      .toThrow('unavailable')
  })

  it('rejects a request that exceeds configured context limits', () => {
    expect(() => resolveRoute({
      storyTitle: 'Large',
      acceptanceCriteria: 'Works',
      routingMode: 'specific',
      preferredProvider: 'groq'
    }, [{ ...catalog[0], maxInputTokens: 100 }], 101)).toThrow('Context limit')
  })
})
