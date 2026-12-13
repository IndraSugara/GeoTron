import cors from 'cors'
import express from 'express'
import { createEventRouter } from './routes/events.js'
import { createSpatialRouter } from './routes/spatial.js'
import { createWrappedRouter } from './routes/wrapped.js'
import { asyncHandler, errorHandler } from './middleware/errors.js'
import { getSyncMetadata } from './services/eventService.js'
import { refreshEventLists } from './services/syncService.js'

export function createApp() {
  const app = express()

  app.disable('x-powered-by')
  app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',').map((value) => value.trim()) ?? true }))
  app.use(express.json({ limit: '100kb' }))

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok', service: 'geotron-backend', timestamp: new Date().toISOString() })
  })

  app.get('/api/meta', asyncHandler(async (_request, response) => {
    response.json(await getSyncMetadata())
  }))

  app.post('/api/admin/sync', asyncHandler(async (request, response) => {
    const adminToken = process.env.ADMIN_TOKEN
    if (!adminToken || request.get('authorization') !== `Bearer ${adminToken}`) {
      return response.status(403).json({ error: { code: 'FORBIDDEN', message: 'Administrative access is not available.' } })
    }
    response.json(await refreshEventLists())
  }))

  app.use('/api/events', createEventRouter())
  app.use('/api/spatial', createSpatialRouter())
  app.use('/api/geofact', createWrappedRouter())
  app.use('/api/wrapped', createWrappedRouter())

  app.use((_request, response) => {
    response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } })
  })
  app.use(errorHandler)

  return app
}