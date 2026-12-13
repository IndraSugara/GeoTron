import 'dotenv/config'

const defaultMagmaUrl = 'https://vsi.esdm.go.id/data'

export const settings = {
  port: Number.parseInt(process.env.PORT ?? '8080', 10),
  magmaBaseUrl: (process.env.MAGMA_BASE_URL ?? defaultMagmaUrl).replace(/\/+$/, ''),
  magmaAppId: process.env.MAGMA_APP_ID,
  magmaAppSecret: process.env.MAGMA_APP_SECRET,
  magmaAccessToken: process.env.MAGMA_ACCESS_TOKEN,
  magmaMode: process.env.MAGMA_MODE ?? 'live',
  cacheTtlSeconds: Number.parseInt(process.env.CACHE_TTL_SECONDS ?? '300', 10),
  wrappedCacheTtlSeconds: Number.parseInt(process.env.WRAPPED_CACHE_TTL_SECONDS ?? '900', 10),
  wrappedMaxPages: Number.parseInt(process.env.WRAPPED_MAX_PAGES ?? '12', 10),
  requestTimeoutMs: Number.parseInt(process.env.REQUEST_TIMEOUT_MS ?? '10000', 10),
  databasePath: process.env.DATABASE_PATH ?? './data/geotron.sqlite',
  tokenPath: process.env.TOKEN_PATH ?? './data/magma-token.json',
  adminToken: process.env.ADMIN_TOKEN,
}

if (!Number.isInteger(settings.port) || settings.port < 1 || settings.port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.')
}

if (!['live', 'mock'].includes(settings.magmaMode)) {
  throw new Error('MAGMA_MODE must be either live or mock.')
}