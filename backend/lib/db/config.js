import fs from 'node:fs'
import path from 'node:path'

/**
 * Reads TiDB Cloud / MySQL configuration from environment variables.
 *
 * Supported env styles (in priority order):
 *   1. DATABASE_URL  (e.g. mysql://user:pass@host:4000/dbname?ssl={"rejectUnauthorized":true})
 *   2. TIDB_HOST / TIDB_PORT / TIDB_USER / TIDB_PASSWORD / TIDB_DATABASE
 *   3. DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME (generic fallback)
 *
 * TLS behavior:
 *   - Enabled by default for *.tidbcloud.com or when TIDB_SSL=true.
 *   - Set TIDB_SSL_CA to a certificate file path OR inline PEM string
 *     (supports escaped \n newlines for cloud dashboard env vars).
 *   - Set TIDB_SSL=false only for local non-TLS MySQL servers.
 */

function parseBool(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback
  const normalized = String(value).trim().toLowerCase()
  if (['1', 'true', 'yes', 'require', 'required'].includes(normalized)) return true
  if (['0', 'false', 'no', 'disable', 'disabled'].includes(normalized)) return false
  return fallback
}

function parsePort(value, fallback = 4000) {
  const port = Number.parseInt(String(value ?? ''), 10)
  return Number.isFinite(port) && port > 0 && port <= 65535 ? port : fallback
}

function parsePositiveInt(value, fallback) {
  const num = Number.parseInt(String(value ?? ''), 10)
  return Number.isFinite(num) && num > 0 ? num : fallback
}

function resolveSsl(host) {
  const hostIsTiDB = /\.tidbcloud\.com$/i.test(host || '')
  const sslEnabled = parseBool(process.env.TIDB_SSL ?? process.env.DB_SSL, hostIsTiDB)
  if (!sslEnabled) return undefined

  const ssl = {
    minVersion: 'TLSv1.2',
    rejectUnauthorized: parseBool(process.env.TIDB_SSL_REJECT_UNAUTHORIZED, true),
  }

  const rawCa = (process.env.TIDB_SSL_CA ?? process.env.DB_SSL_CA ?? '').trim()
  if (rawCa && rawCa !== '<CA_PATH>') {
    if (rawCa.includes('BEGIN CERTIFICATE')) {
      ssl.ca = rawCa.replace(/\\n/g, '\n')
    } else {
      const caPath = path.isAbsolute(rawCa) ? rawCa : path.resolve(process.cwd(), rawCa)
      if (!fs.existsSync(caPath)) {
        throw new Error(`TiDB SSL CA file not found at: ${caPath}`)
      }
      ssl.ca = fs.readFileSync(caPath, 'utf8')
    }
  }

  return ssl
}

function parseDatabaseUrl(rawUrl) {
  const parsed = new URL(rawUrl)
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''))
  return {
    host: parsed.hostname,
    port: parsePort(parsed.port, 4000),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database,
    sslParam: parsed.searchParams.get('ssl'),
  }
}

export function isMysqlConfigured() {
  return Boolean(
    process.env.DATABASE_URL?.trim() ||
      process.env.TIDB_HOST?.trim() ||
      process.env.DB_HOST?.trim(),
  )
}

export function getMysqlConfig() {
  const databaseUrl = process.env.DATABASE_URL?.trim()

  let host = ''
  let port = 4000
  let user = ''
  let password = ''
  let database = ''
  let ssl

  if (databaseUrl) {
    const parsed = parseDatabaseUrl(databaseUrl)
    host = parsed.host
    port = parsed.port
    user = parsed.user
    password = parsed.password
    database = parsed.database
    if (parsed.sslParam) {
      try {
        ssl = JSON.parse(parsed.sslParam)
      } catch {
        ssl = resolveSsl(host)
      }
    } else {
      ssl = resolveSsl(host)
    }
  } else {
    host = (process.env.TIDB_HOST ?? process.env.DB_HOST ?? '').trim()
    port = parsePort(process.env.TIDB_PORT ?? process.env.DB_PORT, 4000)
    user = (process.env.TIDB_USER ?? process.env.DB_USER ?? '').trim()
    password = process.env.TIDB_PASSWORD ?? process.env.DB_PASSWORD ?? ''
    database = (process.env.TIDB_DATABASE ?? process.env.DB_NAME ?? '').trim()
    ssl = resolveSsl(host)
  }

  if (!host) throw new Error('Database host is missing. Set TIDB_HOST or DATABASE_URL.')
  if (!user) throw new Error('Database username is missing. Set TIDB_USER or DATABASE_URL.')
  if (!database) throw new Error('Database name is missing. Set TIDB_DATABASE or DATABASE_URL.')

  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME)
  const defaultPoolLimit = isServerless ? 5 : 10

  return {
    host,
    port,
    user,
    password,
    database,
    ssl,
    timezone: 'Z',
    charset: 'utf8mb4',
    waitForConnections: true,
    connectionLimit: parsePositiveInt(process.env.TIDB_POOL_SIZE, defaultPoolLimit),
    maxIdle: parsePositiveInt(process.env.TIDB_MAX_IDLE, defaultPoolLimit),
    idleTimeout: parsePositiveInt(process.env.TIDB_IDLE_TIMEOUT_MS, 60_000),
    queueLimit: 0,
    connectTimeout: parsePositiveInt(process.env.TIDB_CONNECT_TIMEOUT_MS, 15_000),
    enableKeepAlive: true,
    keepAliveInitialDelay: 10_000,
    decimalNumbers: true,
    supportBigNumbers: true,
    bigNumberStrings: false,
  }
}

export function getSafeConfigSummary() {
  if (!isMysqlConfigured()) return null
  const cfg = getMysqlConfig()
  return {
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    database: cfg.database,
    ssl: Boolean(cfg.ssl),
    connectionLimit: cfg.connectionLimit,
    isSystemDatabase: ['sys', 'mysql', 'information_schema', 'performance_schema', 'metrics_schema'].includes(
      cfg.database.toLowerCase(),
    ),
  }
}
