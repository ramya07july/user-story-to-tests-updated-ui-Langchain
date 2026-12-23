import { describe, expect, it } from 'vitest'
import { loadEnv } from '../src/config/env'
import { createModelRegistry } from '../src/llm/modelRegistry'

describe('model registry', () => {
  it('includes Groq, OpenAI, and Anthropic catalog entries', () => {
    const registry = createModelRegistry(loadEnv())
    expect(registry.catalog.map(entry => entry.provider)).toEqual(['groq', 'openai', 'anthropic'])
  })

  it('reports availability from provider configuration', () => {
    const env = loadEnv()
    const registry = createModelRegistry(env)
    expect(registry.isAvailable('groq')).toBe(Boolean(env.GROQ_API_KEY))
  })

  it('rejects creating an unconfigured provider', () => {
    const env = loadEnv()
    const registry = createModelRegistry({
      ...env,
      OPENAI_API_KEY: undefined,
      ANTHROPIC_API_KEY: undefined
    })

    expect(() => registry.create('openai')).toThrow('not configured')
  })

  it('constructs all provider adapters with non-secret test keys', () => {
    const env = loadEnv()
    const registry = createModelRegistry({
      ...env,
      GROQ_API_KEY: 'test-groq-key',
      OPENAI_API_KEY: 'test-openai-key',
      ANTHROPIC_API_KEY: 'test-anthropic-key'
    })

    expect(registry.create('groq').provider).toBe('groq')
    expect(registry.create('openai').provider).toBe('openai')
    expect(registry.create('anthropic').provider).toBe('anthropic')
  })
})
