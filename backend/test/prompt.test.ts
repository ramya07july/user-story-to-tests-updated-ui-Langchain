import { describe, expect, it } from 'vitest'
import { buildLangChainPrompt, TEST_CASE_PROMPT_VERSION } from '../src/prompt'
import { parseGenerateResponse } from '../src/llm/responseParser'

describe('test-case prompt', () => {
  it('builds LangChain system and human messages', async () => {
    const prompts = await buildLangChainPrompt({
      storyTitle: 'Sign in',
      acceptanceCriteria: 'A valid user can sign in',
      description: 'Authentication flow'
    })

    expect(prompts.systemPrompt).toContain('senior QA engineer')
    expect(prompts.userPrompt).toContain('Sign in')
    expect(prompts.userPrompt).toContain('A valid user can sign in')
    expect(TEST_CASE_PROMPT_VERSION).toBe('test-case-generation-v1')
  })

  it('validates and parses an application response', () => {
    const response = parseGenerateResponse(JSON.stringify({
      cases: [{
        id: 'TC-001',
        title: 'Valid sign-in',
        steps: ['Enter valid credentials'],
        expectedResult: 'User is signed in',
        category: 'Positive'
      }],
      promptTokens: 10,
      completionTokens: 20
    }))

    expect(response.cases).toHaveLength(1)
  })

  it('rejects invalid application responses', () => {
    expect(() => parseGenerateResponse(JSON.stringify({ cases: [] }))).toThrow('schema validation')
  })
})
