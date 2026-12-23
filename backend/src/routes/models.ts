import express from 'express'
import { loadEnv } from '../config/env'
import { createModelRegistry } from '../llm/modelRegistry'

export const modelsRouter = express.Router()

modelsRouter.get('/', (_req, res) => {
  const registry = createModelRegistry(loadEnv())
  res.json({
    defaultRoutingMode: 'auto',
    allowSpecificSelection: true,
    allowFallbackDefault: true,
    models: registry.catalog.map(entry => ({
      id: entry.id,
      provider: entry.provider,
      model: entry.model,
      enabled: entry.enabled,
      contextClass: entry.maxInputTokens >= 200000 ? 'large' : 'standard'
    }))
  })
})
