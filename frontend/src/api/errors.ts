export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code = 'API_ERROR',
    public readonly retryable = false,
    public readonly requestId?: string,
    public readonly retryAfterSeconds?: number
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export function normalizeApiError(payload: unknown, status: number): ApiError {
  if (typeof payload === 'object' && payload !== null) {
    const record = payload as Record<string, unknown>
    const nested = record.error
    if (typeof nested === 'string') {
      return new ApiError(nested, status)
    }
    if (typeof nested === 'object' && nested !== null) {
      const error = nested as Record<string, unknown>
      return new ApiError(
        typeof error.message === 'string' ? error.message : `Request failed (${status})`,
        status,
        typeof error.code === 'string' ? error.code : 'API_ERROR',
        error.retryable === true,
        typeof error.requestId === 'string' ? error.requestId : undefined,
        typeof error.retryAfterSeconds === 'number' ? error.retryAfterSeconds : undefined
      )
    }
  }
  return new ApiError(`Request failed (${status})`, status)
}
