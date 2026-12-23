import { collectDefaultMetrics, Counter, Histogram, Registry, contentType } from '@prometheus-io/client'

export const metricsRegistry = new Registry()
collectDefaultMetrics({ register: metricsRegistry })

export const generationRequests = new Counter({
  name: 'backend_generation_requests_total',
  help: 'User story generation requests',
  labelNames: ['status', 'provider', 'fallback'],
  registers: [metricsRegistry]
})

export const generationDuration = new Histogram({
  name: 'backend_generation_duration_seconds',
  help: 'User story generation duration in seconds',
  labelNames: ['status'],
  registers: [metricsRegistry]
})

export async function renderMetrics(): Promise<string> {
  return metricsRegistry.metrics()
}

export { contentType }
