import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app'
import { loadEnv } from '../src/config/env'

describe('backend health routes', () => {
  const app = createApp(loadEnv())

  it('returns liveness', async () => {
    const response = await request(app).get('/api/health/live')
    expect(response.status).toBe(200)
    expect(response.body.status).toBe('alive')
  })

  it('returns readiness without exposing secrets', async () => {
    const response = await request(app).get('/api/health/ready')
    expect(response.status).toBe(200)
    expect(response.body.status).toBe('ready')
    expect(response.body.configuration).toBeDefined()
    expect(JSON.stringify(response.body)).not.toContain('apiKey')
  })

  it('returns a structured 404', async () => {
    const response = await request(app).get('/api/not-a-route')
    expect(response.status).toBe(404)
    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND')
  })

  it('returns the allowlisted model catalog without secrets', async () => {
    const response = await request(app).get('/api/models')
    expect(response.status).toBe(200)
    expect(response.body.models.map((entry: { provider: string }) => entry.provider))
      .toEqual(['groq', 'openai', 'anthropic'])
    expect(JSON.stringify(response.body)).not.toContain('test-groq-key')
  })

  it('returns Prometheus-compatible metrics', async () => {
    const response = await request(app).get('/api/metrics')
    expect(response.status).toBe(200)
    expect(response.text).toContain('backend_generation_requests_total')
  })
})
