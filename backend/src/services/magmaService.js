import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { settings } from '../config/settings.js'
import { AppError } from '../utils/errors.js'

let tokenState
let pendingTokenRequest
const recentRequestTimestamps = []
const MAX_REQUESTS_PER_MINUTE = 55
const RATE_WINDOW_MS = 60_000

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForRateLimitSlot() {
  while (true) {
    const now = Date.now()
    while (recentRequestTimestamps.length > 0 && now - recentRequestTimestamps[0] >= RATE_WINDOW_MS) {
      recentRequestTimestamps.shift()
    }
    if (recentRequestTimestamps.length < MAX_REQUESTS_PER_MINUTE) {
      recentRequestTimestamps.push(now)
      return
    }
    const waitMs = Math.max(50, RATE_WINDOW_MS - (now - recentRequestTimestamps[0]) + 25)
    await sleep(Math.min(waitMs, 2000))
  }
}

function parseRetryAfterSeconds(headerValue) {
  if (!headerValue) return null
  const asNumber = Number(headerValue)
  if (Number.isFinite(asNumber) && asNumber >= 0) return asNumber
  const parsedDate = Date.parse(headerValue)
  if (Number.isFinite(parsedDate)) {
    return Math.max(0, Math.ceil((parsedDate - Date.now()) / 1000))
  }
  return null
}

function missingCredentials() {
  if (settings.magmaAccessToken) return false
  return !settings.magmaAppId || !settings.magmaAppSecret
}

async function loadToken() {
  if (settings.magmaAccessToken) return { token: settings.magmaAccessToken }
  if (tokenState) return tokenState
  try {
    tokenState = JSON.parse(await readFile(resolve(settings.tokenPath), 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw new AppError(500, 'TOKEN_STORE_ERROR', 'Could not read the local MAGMA token cache.')
  }
  return tokenState
}

async function saveToken(value) {
  if (settings.magmaAccessToken) return
  const path = resolve(settings.tokenPath)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(value), { mode: 0o600 })
  tokenState = value
}

function tokenExpired(value) {
  if (!value?.expired_at) return false
  const expiryDate = Date.parse(`${value.expired_at.replace(' ', 'T')}Z`)
  return Number.isFinite(expiryDate) && Date.now() >= expiryDate + 24 * 60 * 60 * 1000
}

async function requestJson(url, options = {}, { attempt = 0 } = {}) {
  await waitForRateLimitSlot()
  let response
  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(settings.requestTimeoutMs),
      headers: { Accept: 'application/json', ...options.headers },
    })
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new AppError(504, 'MAGMA_TIMEOUT', 'MAGMA request timed out.')
    }
    throw new AppError(502, 'MAGMA_UNAVAILABLE', 'Could not connect to MAGMA.')
  }

  const body = await response.text()
  let payload
  try {
    payload = JSON.parse(body)
  } catch {
    throw new AppError(502, 'MAGMA_INVALID_RESPONSE', 'MAGMA returned a non-JSON response.')
  }
  if (!response.ok) {
    const retryAfterSeconds = parseRetryAfterSeconds(response.headers.get('retry-after'))
    if (response.status === 429 && attempt < 1 && retryAfterSeconds !== null && retryAfterSeconds <= 5) {
      await sleep(Math.max(200, retryAfterSeconds * 1000))
      return requestJson(url, options, { attempt: attempt + 1 })
    }
    throw new AppError(
      response.status === 429 ? 429 : 502,
      response.status === 429 ? 'MAGMA_RATE_LIMITED' : 'MAGMA_HTTP_ERROR',
      response.status === 429
        ? 'MAGMA rate limit reached. Respecting Retry-After cooldown.'
        : 'MAGMA rejected the request.',
      {
        upstreamStatus: response.status,
        ...(retryAfterSeconds !== null ? { retryAfterSeconds } : {}),
      },
    )
  }
  return payload
}

async function getAccessToken() {
  const cached = await loadToken()
  if (cached?.token && !tokenExpired(cached)) return cached.token
  if (cached?.token) tokenState = null
  if (pendingTokenRequest) return pendingTokenRequest
  if (missingCredentials()) {
    throw new AppError(503, 'MAGMA_NOT_CONFIGURED', 'Configure MAGMA_ACCESS_TOKEN or MAGMA_APP_ID and MAGMA_APP_SECRET on the backend.')
  }

  pendingTokenRequest = (async () => {
    const loginUrl = new URL(`${settings.magmaBaseUrl}/api/login/stakeholder`)
    loginUrl.searchParams.set('app_id', settings.magmaAppId)
    loginUrl.searchParams.set('secret_key', settings.magmaAppSecret)
    const result = await requestJson(loginUrl, { method: 'POST' })
    if (typeof result.token !== 'string' || !result.token) {
      throw new AppError(502, 'MAGMA_INVALID_LOGIN', 'MAGMA login response did not contain a token.')
    }
    await saveToken({ token: result.token, expired_at: result.expired_at ?? null })
    return result.token
  })()
  try {
    return await pendingTokenRequest
  } finally {
    pendingTokenRequest = null
  }
}

export async function fetchMagma(path, query = {}) {
  if (!path.startsWith('/api/v2/')) {
    throw new AppError(500, 'INVALID_UPSTREAM_PATH', 'Only verified MAGMA v2 JSON routes are supported by this service.')
  }

  const token = await getAccessToken()
  const url = new URL(`${settings.magmaBaseUrl}${path}`)
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }

  try {
    return await requestJson(url, { headers: { Authorization: `Bearer ${token}` } })
  } catch (error) {
    if (error instanceof AppError && error.details?.upstreamStatus === 401) {
      throw new AppError(503, 'MAGMA_TOKEN_REVOKED', 'The stored MAGMA token was rejected. Check the credential subscription or replace MAGMA_ACCESS_TOKEN; automatic login retries are disabled to respect MAGMA login limits.')
    }
    throw error
  }
}

export async function fetchPublicMagma(path, query = {}) {
  if (!path.startsWith('/api/public/')) {
    throw new AppError(500, 'INVALID_UPSTREAM_PATH', 'Only verified public MAGMA routes are supported by this service.')
  }
  const url = new URL(`${settings.magmaBaseUrl}${path}`)
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }
  return requestJson(url)
}