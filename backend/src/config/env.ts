import dotenv from 'dotenv'
import path from 'path'
import { z } from 'zod'

const envPath = path.join(__dirname, '../../../.env')
dotenv.config({ path: envPath })

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8080),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  GROQ_API_KEY: z.string().optional(),
  GROQ_API_BASE: z.string().url().optional(),
  GROQ_MODEL: z.string().min(1).optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().min(1).optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().min(1).optional(),
  LLM_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(60000),
  LLM_MAX_CONCURRENT_REQUESTS: z.coerce.number().int().positive().default(10),
  JIRA_API_BASE: z.string().url().optional(),
  JIRA_EMAIL_ID: z.string().email().optional(),
  JIRA_API_KEY: z.string().min(1).optional()
})

export type Env = z.infer<typeof envSchema>

export function loadEnv(): Env {
  const parsed = envSchema.safeParse({
    PORT: process.env.PORT,
    CORS_ORIGIN: process.env.CORS_ORIGIN,
    NODE_ENV: process.env.NODE_ENV,
    LOG_LEVEL: process.env.LOG_LEVEL,
    GROQ_API_KEY: process.env.GROQ_API_KEY || process.env.groq_API_KEY,
    GROQ_API_BASE: process.env.GROQ_API_BASE || process.env.groq_API_BASE,
    GROQ_MODEL: process.env.GROQ_MODEL || process.env.groq_MODEL,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    OPENAI_MODEL: process.env.OPENAI_MODEL,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL,
    LLM_REQUEST_TIMEOUT_MS: process.env.LLM_REQUEST_TIMEOUT_MS,
    LLM_MAX_CONCURRENT_REQUESTS: process.env.LLM_MAX_CONCURRENT_REQUESTS,
    JIRA_API_BASE: process.env.JIRA_API_BASE,
    JIRA_EMAIL_ID: process.env.JIRA_EMAIL_ID || process.env.JIRA_EMAIL,
    JIRA_API_KEY: process.env.JIRA_API_KEY
  })

  if (!parsed.success) {
    throw new Error(`Invalid environment configuration: ${parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`)
  }
  return parsed.data
}
