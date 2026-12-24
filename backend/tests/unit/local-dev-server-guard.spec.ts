import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import {
  assertLocalDevDatabaseForNextDev,
  isNextDevServerArgv,
  shouldEnforceLocalDevDatabase,
} from '@/lib/local-dev-server-guard'

const LOCAL_URL = 'postgresql://seham:seham_dev_change_me@127.0.0.1:55432/seham_latino'
const NEON_URL =
  'postgresql://user:pass@ep-sparkling-butterfly-bgy1mfbs-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require'

describe('local-dev-server-guard', () => {
  let tempRoot: string

  afterEach(() => {
    if (tempRoot && fs.existsSync(tempRoot)) {
      fs.rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('detects next dev argv', () => {
    expect(isNextDevServerArgv(['node', '/app/node_modules/next/dist/bin/next', 'dev'])).toBe(true)
    expect(isNextDevServerArgv(['node', 'next', 'dev'])).toBe(true)
    expect(isNextDevServerArgv(['node', 'next', 'start'])).toBe(false)
  })

  it('case 4: skips enforcement on Vercel production runtime', () => {
    expect(
      shouldEnforceLocalDevDatabase(
        { VERCEL: '1', APP_ENV: 'production', DATABASE_URL: NEON_URL },
        ['node', 'next', 'dev'],
      ),
    ).toBe(false)
  })

  it('case 1: allows local Docker when .env.local is present', () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'seham-dev-guard-'))
    fs.writeFileSync(path.join(tempRoot, '.env.local'), `DATABASE_URL=${LOCAL_URL}\n`, 'utf8')
    expect(() =>
      assertLocalDevDatabaseForNextDev({
        backendRoot: tempRoot,
        env: { DATABASE_URL: LOCAL_URL, DATABASE_URL_UNPOOLED: LOCAL_URL },
      }),
    ).not.toThrow()
  })

  it('case 2: blocks when .env.local is missing (Neon only in .env)', () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'seham-dev-guard-'))
    expect(() =>
      assertLocalDevDatabaseForNextDev({
        backendRoot: tempRoot,
        env: { DATABASE_URL: NEON_URL },
      }),
    ).toThrow(/Refusing local next dev without backend\/\.env\.local/)
  })

  it('case 3: blocks when .env.local points at a remote host', () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'seham-dev-guard-'))
    fs.writeFileSync(path.join(tempRoot, '.env.local'), `DATABASE_URL=${NEON_URL}\n`, 'utf8')
    expect(() =>
      assertLocalDevDatabaseForNextDev({
        backendRoot: tempRoot,
        env: { DATABASE_URL: NEON_URL },
      }),
    ).toThrow(/Refusing local next dev against remote database/)
  })
})