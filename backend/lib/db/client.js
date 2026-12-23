import mysql from 'mysql2/promise'
import { getMysqlConfig } from './config.js'

/**
 * Global singleton pool for TiDB Cloud / MySQL.
 * Stored on globalThis so Next.js hot reloads and warm serverless functions
 * reuse the same pool instead of exhausting database connections.
 */
const GLOBAL_KEY = '__bpcgMysqlState'

function getState() {
  if (!globalThis[GLOBAL_KEY]) {
    globalThis[GLOBAL_KEY] = {
      pool: null,
      configKey: null,
      schemaReady: null,
    }
  }
  return globalThis[GLOBAL_KEY]
}

function makeConfigKey(cfg) {
  return `${cfg.user}@${cfg.host}:${cfg.port}/${cfg.database}?ssl=${Boolean(cfg.ssl)}`
}

export function getPool() {
  const state = getState()
  const cfg = getMysqlConfig()
  const key = makeConfigKey(cfg)

  if (state.pool && state.configKey !== key) {
    state.pool.end().catch(() => {})
    state.pool = null
    state.schemaReady = null
  }

  if (!state.pool) {
    state.pool = mysql.createPool(cfg)
    state.configKey = key
  }

  return state.pool
}

export async function query(sql, params = []) {
  const pool = getPool()
  const [rows] = await pool.execute(sql, params)
  return rows
}

export async function withTransaction(fn) {
  const conn = await getPool().getConnection()
  try {
    await conn.beginTransaction()
    const result = await fn(conn)
    await conn.commit()
    return result
  } catch (error) {
    await conn.rollback()
    throw error
  } finally {
    conn.release()
  }
}

export async function pingDatabase() {
  const startedAt = Date.now()
  const rows = await query('SELECT 1 AS ok, DATABASE() AS db, VERSION() AS version')
  return {
    ok: true,
    database: rows[0]?.db ?? null,
    version: rows[0]?.version ?? null,
    latencyMs: Date.now() - startedAt,
  }
}

export function getSchemaState() {
  return getState()
}

export async function closePool() {
  const state = getState()
  if (state.pool) {
    const oldPool = state.pool
    state.pool = null
    state.configKey = null
    state.schemaReady = null
    await oldPool.end()
  }
}
