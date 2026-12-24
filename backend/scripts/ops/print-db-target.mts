/** Prints non-secret database target metadata (for ops diagnostics). */
import '../../src/lib/load-env.ts'

import {
  isLocalDatabaseUrl,
  isNeonHost,
  parseDatabaseUrl,
  resolveDatabaseTargets,
  selectActiveDatabaseUrl,
} from '../../src/lib/database-connection.ts'

function meta(url: string, name: string) {
  const u = parseDatabaseUrl(url, name)
  return {
    host: u.hostname,
    port: u.port || '5432',
    database: decodeURIComponent(u.pathname.replace(/^\//, '')),
    local: isLocalDatabaseUrl(url),
    neon: isNeonHost(u.hostname),
    sslmode: u.searchParams.get('sslmode'),
  }
}

const targets = resolveDatabaseTargets(process.env)
const direct = selectActiveDatabaseUrl(targets, true)
const runtime = selectActiveDatabaseUrl(targets, false)

console.log(
  JSON.stringify(
    {
      runtimeSource: targets.runtimeSource,
      directSource: targets.directSource,
      migrateUses: meta(direct, 'migrate-direct'),
      appRuntime: meta(runtime, 'runtime'),
      appEnv: process.env.APP_ENV ?? '(unset)',
    },
    null,
    2,
  ),
)