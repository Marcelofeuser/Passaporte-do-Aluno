import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

function getDatabaseHost(connectionString: string | undefined) {
  if (connectionString) return new URL(connectionString).hostname.toLowerCase()
  return process.env.PGHOST?.toLowerCase()
}

function isLocalOrInternalDatabaseHost(hostname: string | undefined) {
  return (
    !hostname ||
    hostname.startsWith('/') ||
    ['localhost', '127.0.0.1', '::1'].includes(hostname) ||
    hostname.endsWith('.railway.internal')
  )
}

function resolveDatabaseSsl(connectionString: string | undefined) {
  const explicit = process.env.DATABASE_SSL?.trim().toLowerCase()
  if (explicit === 'false' || explicit === '0' || explicit === 'disable') return false
  if (explicit === 'true' || explicit === '1' || explicit === 'require') return true

  if (connectionString) {
    const sslMode = new URL(connectionString).searchParams.get('sslmode')?.toLowerCase()
    if (sslMode === 'disable') return false
    if (sslMode === 'require' || sslMode === 'verify-ca' || sslMode === 'verify-full') return true
  }

  return !isLocalOrInternalDatabaseHost(getDatabaseHost(connectionString))
}

function secureDatabaseUrl(connectionString: string | undefined, useSsl: boolean) {
  if (!connectionString || !useSsl) return connectionString
  const url = new URL(connectionString)
  if (!url.searchParams.has('sslmode')) {
    url.searchParams.set('sslmode', 'require')
  }
  return url.toString()
}

const databaseConnectionString = process.env.DATABASE_URL
const databaseUsesSsl = resolveDatabaseSsl(databaseConnectionString)

export const pool = new Pool({
  connectionString: secureDatabaseUrl(databaseConnectionString, databaseUsesSsl),
  ...(databaseUsesSsl
    ? {
        ssl:
          process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'false'
            ? { rejectUnauthorized: false }
            : true,
      }
    : {}),
})
export const db = drizzle(pool, { schema })
