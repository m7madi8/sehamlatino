/**
 * Dry-run capable migration planner for local Payload media → S3-compatible storage.
 * Does not delete local files. Does not upload without --execute.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import config from '@/payload.config'
import { getEnv } from '@/lib/env'
import { isObjectStorageConfigured } from '@/lib/media-storage'
import { getPayload } from 'payload'

const execute = process.argv.includes('--execute')
const dryRun = !execute

const env = getEnv()
if (env.MEDIA_STORAGE_MODE !== 's3' || !isObjectStorageConfigured(env)) {
  console.error('[media-migrate] S3 storage is not configured. Set MEDIA_STORAGE_MODE=s3 and credentials.')
  process.exit(1)
}

const payload = await getPayload({ config: await config })
const media = await payload.find({
  collection: 'media',
  limit: 5000,
  pagination: false,
  overrideAccess: true,
})

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let missing = 0
let planned = 0

for (const doc of media.docs) {
  const filename = typeof doc.filename === 'string' ? doc.filename : null
  if (!filename) continue

  const localPath = path.join(root, 'media', filename)
  const exists = existsSync(localPath)
  if (!exists) {
    missing += 1
    console.log(`[media-migrate] missing_local file=${filename} id=${doc.id}`)
    continue
  }

  planned += 1
  const objectKey = `${env.S3_MEDIA_PREFIX ?? 'academy/media'}/${filename}`
  console.log(`[media-migrate] plan_upload id=${doc.id} key=${objectKey} dryRun=${dryRun}`)
}

console.log(
  JSON.stringify({
    status: dryRun ? 'dry_run_complete' : 'execute_not_implemented',
    planned,
    missing,
    note: dryRun
      ? 'Re-run with --execute after authorizing a real bucket (not enabled in this phase).'
      : 'Object upload execution requires authorized bucket credentials and operator approval.',
  }),
)