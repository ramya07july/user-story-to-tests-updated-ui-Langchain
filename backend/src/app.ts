import express from 'express'
import cors from 'cors'
import pinoHttp from 'pino-http'
import crypto from 'crypto'
import { Env } from './config/env'
import { createLogger } from './observability/logger'
import { createErrorHandler } from './middleware/errorHandler'
import { generateRouter } from './routes/generate'
import { jiraRouter } from './routes/jira'
import { modelsRouter } from './routes/models'
import { contentType, renderMetrics } from './observability/metrics'

export function createApp(env: Env) {
  const app = express()
  const logger = createLogger(env)

  app.use(pinoHttp({
    logger,
    genReqId: req => (req.headers['x-request-id'] as string) || crypto.randomUUID(),
    customSuccessMessage: req => `${req.method} ${req.url} completed`,
    customErrorMessage: req => `${req.method} ${req.url} failed`
  }))

  app.use((req, res, next) => {
    const requestId = (req as any).id
    res.setHeader('x-request-id', requestId)
    next()
  })

  app.use(cors({
    origin: env.CORS_ORIGIN,
    credentials: true
  }))
  app.use(express.json({ limit: '10mb' }))
  app.use(express.urlencoded({ extended: true }))

  app.get('/api/health/live', (_req, res) => {
    res.json({ status: 'alive', timestamp: new Date().toISOString() })
  })

  app.get('/api/health/ready', (_req, res) => {
    res.json({
      status: 'ready',
      timestamp: new Date().toISOString(),
      configuration: {
        groqConfigured: Boolean(env.GROQ_API_KEY),
        jiraConfigured: Boolean(env.JIRA_API_BASE && env.JIRA_EMAIL_ID && env.JIRA_API_KEY)
      }
    })
  })

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() })
  })

  app.get('/api/metrics', async (_req, res) => {
    res.setHeader('Content-Type', contentType)
    res.send(await renderMetrics())
  })

  app.use('/api/generate-tests', generateRouter)
  app.use('/api/jira', jiraRouter)
  app.use('/api/models', modelsRouter)

  app.use('*', (req, res) => {
    res.status(404).json({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Route not found',
        requestId: (req as any).id
      }
    })
  })

  app.use(createErrorHandler(env))

  return app
}
