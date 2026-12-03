import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'

/** Healthcheck da aplicação e da conexão com o Neon PostgreSQL. */
export async function GET() {
  try {
    await pool.query('SELECT 1')
    return NextResponse.json({
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    logger.error('health.database_check_failed', { error })
    return NextResponse.json(
      {
        status: 'error',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    )
  }
}
