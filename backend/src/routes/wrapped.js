import { Router } from 'express'
import { asyncHandler } from '../utils/errors.js'
import { generateWrappedBundle } from '../services/wrappedEngine.js'

export function createWrappedRouter() {
  const router = Router()

  router.get('/overview', asyncHandler(async (request, response) => {
    const bundle = await generateWrappedBundle(request.query)
    response.json({
      meta: bundle.meta,
      data: {
        overview: bundle.overview,
        top_category: bundle.top_category,
      },
    })
  }))

  router.get('/earthquake', asyncHandler(async (request, response) => {
    const bundle = await generateWrappedBundle(request.query)
    response.json({ meta: bundle.meta, data: bundle.earthquake })
  }))

  router.get('/volcano', asyncHandler(async (request, response) => {
    const bundle = await generateWrappedBundle(request.query)
    response.json({ meta: bundle.meta, data: bundle.volcano })
  }))

  router.get('/ground-movement', asyncHandler(async (request, response) => {
    const bundle = await generateWrappedBundle(request.query)
    response.json({ meta: bundle.meta, data: bundle.ground_movement })
  }))

  router.get('/geography', asyncHandler(async (request, response) => {
    const bundle = await generateWrappedBundle(request.query)
    response.json({ meta: bundle.meta, data: bundle.geography })
  }))

  router.get('/timeline', asyncHandler(async (request, response) => {
    const bundle = await generateWrappedBundle(request.query)
    response.json({ meta: bundle.meta, data: bundle.timeline })
  }))

  router.get('/insights', asyncHandler(async (request, response) => {
    const bundle = await generateWrappedBundle(request.query)
    response.json({ meta: bundle.meta, data: bundle.insights })
  }))

  router.get('/summary', asyncHandler(async (request, response) => {
    const bundle = await generateWrappedBundle(request.query)
    response.json(bundle)
  }))

  return router
}
