import { z } from 'zod'

export const GenerateRequestSchema = z.object({
  storyTitle: z.string().min(1, 'Story title is required'),
  summary: z.string().optional(),
  acceptanceCriteria: z.string().min(1, 'Acceptance criteria is required'),
  description: z.string().optional(),
  additionalInfo: z.string().optional(),
  routingMode: z.enum(['auto', 'specific']).optional().default('auto'),
  preferredProvider: z.enum(['groq', 'openai', 'anthropic']).optional(),
  preferredModel: z.string().optional(),
  complexityOverride: z.enum(['low', 'medium', 'high']).optional(),
  allowFallback: z.boolean().optional().default(true)
})

export const JiraConnectionConfigSchema = z.object({
  baseUrl: z.string().url().refine(value => {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname.endsWith('.atlassian.net') && url.pathname === '/'
  }, 'Use an HTTPS Atlassian Cloud base URL'),
  email: z.string().email(),
  apiToken: z.string().min(1, 'Jira API token is required')
})

export const TestCaseSchema = z.object({
  id: z.string(),
  title: z.string(),
  steps: z.array(z.string()),
  testData: z.string().optional(),
  expectedResult: z.string(),
  category: z.string()
})

export const GenerateResponseSchema = z.object({
  cases: z.array(TestCaseSchema),
  model: z.string().optional(),
  promptTokens: z.number(),
  completionTokens: z.number(),
  provider: z.enum(['groq', 'openai', 'anthropic']).optional(),
  routingReason: z.string().optional(),
  fallbackUsed: z.boolean().optional()
})

// Type exports
export type GenerateRequest = z.infer<typeof GenerateRequestSchema>
export type TestCase = z.infer<typeof TestCaseSchema>
export type GenerateResponse = z.infer<typeof GenerateResponseSchema>