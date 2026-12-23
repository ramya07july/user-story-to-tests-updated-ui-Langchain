import { GenerateResponse, GenerateResponseSchema } from '../schemas'

export function parseGenerateResponse(content: string): GenerateResponse {
  const normalized = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')

  let parsed: unknown
  try {
    parsed = JSON.parse(normalized)
  } catch (error) {
    throw new Error(`Invalid JSON response from LLM adapter: ${error}`)
  }

  const result = GenerateResponseSchema.safeParse(parsed)
  if (!result.success) {
    throw new Error(`LLM response failed schema validation: ${result.error.message}`)
  }
  return result.data
}
