import { NextResponse } from 'next/server'
import { isMysqlConfigured, pingDatabase } from '@/lib/db'
import { getDatabaseDriver, getStore } from '@/lib/store'

export const dynamic = 'force-dynamic'

export async function GET() {
  const driver = getDatabaseDriver()
  try {
    if (isMysqlConfigured()) {
      const ping = await pingDatabase()
      return NextResponse.json({
        ok: true,
        driver,
        database: ping.database,
        latencyMs: ping.latencyMs,
      })
    }

    const startedAt = Date.now()
    const store = await getStore()
    await store.count('settings', {})
    return NextResponse.json({
      ok: true,
      driver: store.driver,
      latencyMs: Date.now() - startedAt,
    })
  } catch (error) {
    console.error('[health] database check failed:', error)
    return NextResponse.json(
      {
        ok: false,
        driver,
        error: 'Database connection failed',
      },
      { status: 503 },
    )
  }
}
