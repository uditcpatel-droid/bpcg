#!/usr/bin/env node
/**
 * Standalone TiDB Cloud / MySQL connection verifier (npm run db:check).
 * Loads .env.local and .env, connects over TLS, runs SELECT 1, and checks schema.
 */
import fs from 'node:fs'
import path from 'node:path'

function loadEnv() {
  for (const file of ['.env.local', '.env']) {
    const full = path.join(process.cwd(), file)
    if (!fs.existsSync(full)) continue
    for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
      if (/^\s*#/.test(line)) continue
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i)
      if (!match) continue
      const key = match[1]
      const raw = match[2].trim()
      const value = raw.replace(/^["']|["']$/g, '')
      if (process.env[key] === undefined) process.env[key] = value
    }
  }
}

loadEnv()

const { closePool, getSafeConfigSummary, isMysqlConfigured, pingDatabase, query } = await import(
  '../lib/db/index.js'
)

if (!isMysqlConfigured()) {
  console.error('No TiDB/MySQL env vars found. Set TIDB_HOST / TIDB_USER / TIDB_PASSWORD / TIDB_DATABASE (or DATABASE_URL) in .env.local.')
  process.exit(1)
}

const summary = getSafeConfigSummary()
console.log('Checking TiDB / MySQL connection...')
console.log(`  host     : ${summary.host}:${summary.port}`)
console.log(`  user     : ${summary.user}`)
console.log(`  database : ${summary.database}`)
console.log(`  ssl      : ${summary.ssl ? 'enabled (TLSv1.2+)' : 'disabled'}`)

if (summary.isSystemDatabase) {
  console.warn(
    `\n  WARNING: "${summary.database}" is a system database. TiDB Cloud does not allow creating app tables in "${summary.database}".`,
  )
  console.warn('  Use "test" or create a dedicated database like "bpcg" and update TIDB_DATABASE.')
}

try {
  const ping = await pingDatabase()
  console.log(`\nOK: Connected in ${ping.latencyMs}ms`)
  console.log(`  active db: ${ping.database}`)
  console.log(`  version  : ${ping.version}`)

  const databases = await query('SHOW DATABASES')
  console.log(`  available: ${databases.map((r) => Object.values(r)[0]).join(', ')}`)

  const tables = await query('SHOW TABLES')
  console.log(
    `  tables   : ${tables.length ? tables.map((r) => Object.values(r)[0]).join(', ') : '(none yet — run npm run seed)'}`,
  )
} catch (error) {
  console.error('\nFAIL: Database connection error')
  console.error(`  code   : ${error.code || 'N/A'}`)
  console.error(`  message: ${error.message}`)
  if (error.code === 'ER_ACCESS_DENIED_ERROR') {
    console.error('\n  Tip: Double-check TIDB_USER and TIDB_PASSWORD in .env.local (note lowercase "l" vs uppercase "I").')
  } else if (error.code === 'ENOTFOUND' || error.code === 'ETIMEDOUT' || error.code === 'ECONNREFUSED') {
    console.error('\n  Tip: Check network access, firewall rules, and that TIDB_HOST/TIDB_PORT match TiDB Cloud.')
  }
  process.exitCode = 1
} finally {
  await closePool()
}
