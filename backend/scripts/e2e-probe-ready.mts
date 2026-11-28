import { config as loadEnv } from 'dotenv'
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const root = path.resolve(import.meta.dirname, '..')
loadEnv({ path: path.join(root, 'e2e.env'), override: true })

const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
const migrations = await client.query('SELECT name FROM payload_migrations ORDER BY name')
console.log('migrations:', migrations.rows)
await client.end()

const base = process.env.SERVER_URL ?? 'http://127.0.0.1:3199'
try {
  const res = await fetch(`${base}/api/ready`)
  console.log('ready status', res.status, await res.text())
} catch (e) {
  console.log('ready fetch failed', e)
}