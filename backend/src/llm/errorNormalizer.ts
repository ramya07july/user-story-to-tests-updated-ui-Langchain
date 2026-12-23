export interface NormalizedProviderError {
  status?: number
  code: 'RATE_LIMITED' | 'CONTEXT_LIMIT' | 'UNAVAILABLE' | 'AUTH' | 'TIMEOUT' | 'PROVIDER_ERROR'
  retryable: boolean
  retryAfterSeconds?: number
  message: string
}

export function normalizeProviderError(error: unknown): NormalizedProviderError {
  const value = error as any
  const status = Number(value?.status || value?.statusCode || value?.response?.status || 0) || undefined
  const message = error instanceof Error ? error.message : String(value?.message || error || 'Provider request failed')
  const combined = `${status || ''} ${message}`.toLowerCase()
  const retryAfterHeader = value?.headers?.get?.('retry-after') || value?.headers?.['retry-after'] || value?.retryAfter
  const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : undefined

  if (status === 429 || combined.includes('rate limit') || combined.includes('too many requests')) {
    return { status, code: 'RATE_LIMITED', retryable: true, retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined, message }
  }
  if (combined.includes('context') && (combined.includes('length') || combined.includes('window') || combined.includes('token'))) {
    return { status, code: 'CONTEXT_LIMIT', retryable: false, message }
  }
  if (status === 401 || status === 403 || combined.includes('api key') || combined.includes('unauthorized')) {
    return { status, code: 'AUTH', retryable: false, message }
  }
  if (status === 408 || combined.includes('timeout') || combined.includes('timed out')) {
    return { status, code: 'TIMEOUT', retryable: true, message }
  }
  if (!status || status >= 500) {
    return { status, code: 'UNAVAILABLE', retryable: true, message }
  }
  return { status, code: 'PROVIDER_ERROR', retryable: false, message }
}
