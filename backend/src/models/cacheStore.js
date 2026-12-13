import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { settings } from '../config/settings.js'

const databasePath = resolve(settings.databasePath)
mkdirSync(dirname(databasePath), { recursive: true })

const database = new DatabaseSync(databasePath)
database.exec(`
  CREATE TABLE IF NOT EXISTS api_cache (
    cache_key TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    last_error TEXT
  );
  CREATE TABLE IF NOT EXISTS wrapped_snapshots (
    snapshot_key TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    last_error TEXT
  );
`)

export function getCache(key) {
  const row = database.prepare('SELECT payload, fetched_at, last_error FROM api_cache WHERE cache_key = ?').get(key)
  if (!row) return null
  return { payload: JSON.parse(row.payload), fetchedAt: row.fetched_at, lastError: row.last_error }
}

export function putCache(key, payload, fetchedAt = new Date().toISOString()) {
  database.prepare(`
    INSERT INTO api_cache (cache_key, payload, fetched_at, last_error)
    VALUES (?, ?, ?, NULL)
    ON CONFLICT(cache_key) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at, last_error = NULL
  `).run(key, JSON.stringify(payload), fetchedAt)
  return { payload, fetchedAt, lastError: null }
}

export function markCacheError(key, message) {
  database.prepare('UPDATE api_cache SET last_error = ? WHERE cache_key = ?').run(message.slice(0, 300), key)
}

export function listCacheMetadata() {
  return database.prepare('SELECT cache_key, fetched_at, last_error FROM api_cache ORDER BY cache_key').all()
}

export function getWrappedSnapshot(key) {
  const row = database.prepare('SELECT payload, fetched_at, last_error FROM wrapped_snapshots WHERE snapshot_key = ?').get(key)
  if (!row) return null
  return { payload: JSON.parse(row.payload), fetchedAt: row.fetched_at, lastError: row.last_error }
}

export function putWrappedSnapshot(key, payload, fetchedAt = new Date().toISOString()) {
  database.prepare(`
    INSERT INTO wrapped_snapshots (snapshot_key, payload, fetched_at, last_error)
    VALUES (?, ?, ?, NULL)
    ON CONFLICT(snapshot_key) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at, last_error = NULL
  `).run(key, JSON.stringify(payload), fetchedAt)
  return { payload, fetchedAt, lastError: null }
}

export function markWrappedSnapshotError(key, message) {
  database.prepare('UPDATE wrapped_snapshots SET last_error = ? WHERE snapshot_key = ?').run(String(message).slice(0, 300), key)
}