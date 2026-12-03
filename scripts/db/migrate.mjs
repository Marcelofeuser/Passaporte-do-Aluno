#!/usr/bin/env node
/**
 * Runner idempotente de migrações SQL para Railway PostgreSQL.
 * Aplica em ordem todos os arquivos `migrations/*.sql` que ainda não estão
 * registrados na tabela `schema_migrations`.
 *
 * Uso:
 *   DATABASE_URL="postgres://..." pnpm db:migrate
 */
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import pg from 'pg'

const { Pool } = pg

function getDatabaseHost(connectionString) {
  if (connectionString) return new URL(connectionString).hostname.toLowerCase()
  return process.env.PGHOST?.toLowerCase()
}

function isLocalOrInternalHost(hostname) {
  return (
    !hostname ||
    hostname.startsWith('/') ||
    ['localhost', '127.0.0.1', '::1'].includes(hostname) ||
    hostname.endsWith('.railway.internal')
  )
}

function resolveSsl(connectionString) {
  const explicit = process.env.DATABASE_SSL?.trim().toLowerCase()
  if (explicit === 'false' || explicit === '0' || explicit === 'disable') return false
  if (explicit === 'true' || explicit === '1' || explicit === 'require') return true

  if (connectionString) {
    const sslMode = new URL(connectionString).searchParams.get('sslmode')?.toLowerCase()
    if (sslMode === 'disable') return false
    if (sslMode === 'require' || sslMode === 'verify-ca' || sslMode === 'verify-full') return true
  }

  return !isLocalOrInternalHost(getDatabaseHost(connectionString))
}

async function main() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    console.error('Erro: DATABASE_URL não está definida.')
    process.exit(1)
  }

  const useSsl = resolveSsl(connectionString)
  const pool = new Pool({
    connectionString,
    ...(useSsl
      ? {
          ssl:
            process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'false'
              ? { rejectUnauthorized: false }
              : true,
        }
      : {}),
  })

  const migrationsDir = path.resolve(process.cwd(), 'migrations')
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort()

  const client = await pool.connect()
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `)

    const { rows } = await client.query('SELECT filename FROM schema_migrations')
    const applied = new Set(rows.map((r) => r.filename))

    let count = 0
    for (const filename of files) {
      if (applied.has(filename)) {
        console.log(`  [skip] ${filename}`)
        continue
      }
      const sql = await readFile(path.join(migrationsDir, filename), 'utf8')
      console.log(`  [apply] ${filename} ...`)
      await client.query('BEGIN')
      try {
        await client.query(sql)
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename])
        await client.query('COMMIT')
        count++
      } catch (error) {
        await client.query('ROLLBACK')
        console.error(`Falha ao aplicar ${filename}:`, error)
        throw error
      }
    }

    console.log(`\nConcluído: ${count} migração(ões) aplicada(s), ${applied.size} já estavam aplicadas.`)
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch(() => process.exit(1))
