import { ErrorRequestHandler } from 'express'
import { AppError } from '../errors/appError'
import { Env } from '../config/env'

export function createErrorHandler(env: Env): ErrorRequestHandler {
  return (error, req, res, _next) => {
    const requestId = (req as any).id
    const appError = error instanceof AppError
      ? error
      : new AppError('Internal server error', 500, 'INTERNAL_ERROR')

    req.log?.error({ err: error, requestId }, 'Request failed')

    res.status(appError.statusCode).json({
      error: {
        code: appError.code,
        message: env.NODE_ENV === 'production' && !(error instanceof AppError)
          ? 'Internal server error'
          : appError.message,
        requestId
      }
    })
  }
}
