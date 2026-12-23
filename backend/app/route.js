import { NextResponse } from 'next/server'

export function GET() {
  return NextResponse.json({
    ok: true,
    service: 'bpcg-backend',
    health: '/api/health',
  })
}
