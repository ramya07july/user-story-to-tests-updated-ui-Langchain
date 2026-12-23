import { loadEnv } from './config/env'
import { createApp } from './app'
import { createLogger } from './observability/logger'

const env = loadEnv()
const app = createApp(env)
const logger = createLogger(env)

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'Backend server started')
})

function shutdown(signal: string) {
  logger.info({ signal }, 'Shutdown requested')
  server.close(error => {
    if (error) {
      logger.error({ err: error }, 'Server shutdown failed')
      process.exit(1)
    }
    process.exit(0)
  })
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
