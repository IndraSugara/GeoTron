import { Router } from 'express'
import { AppError, asyncHandler } from '../utils/errors.js'
import { getAdministrativeArea, lookupLocationContext } from '../services/eventService.js'

function validateAreaId(value, label) {
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(String(value ?? ''))) {
    throw new AppError(400, 'INVALID_QUERY', `${label} is invalid.`)
  }
  return encodeURIComponent(String(value))
}

export function createSpatialRouter() {
  const router = Router()

  router.get('/my-location', asyncHandler(async (request, response) => {
    response.json(await lookupLocationContext(request.query.lat, request.query.lng))
  }))

  router.get('/provinces', asyncHandler(async (_request, response) => {
    response.json(await getAdministrativeArea('/api/v2/area/provinces'))
  }))

  router.get('/provinces/:provinceId/cities', asyncHandler(async (request, response) => {
    const provinceId = validateAreaId(request.params.provinceId, 'provinceId')
    response.json(await getAdministrativeArea(`/api/v2/area/provinces/${provinceId}/cities`))
  }))

  router.get('/cities/:cityId/districts', asyncHandler(async (request, response) => {
    const cityId = validateAreaId(request.params.cityId, 'cityId')
    response.json(await getAdministrativeArea(`/api/v2/area/cities/${cityId}/districts`))
  }))

  return router
}
