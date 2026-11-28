import type { CollectionBeforeValidateHook } from 'payload'

const MAX_BYTES = 12 * 1024 * 1024

const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
])

const FORBIDDEN_EXT = /\.(exe|bat|cmd|sh|php|js|mjs|cjs|html|htm|svg\.exe)$/i

export const guardMediaUpload: CollectionBeforeValidateHook = ({ data, req }) => {
  const file = req.file
  if (!file) return data

  if (file.size > MAX_BYTES) {
    throw new Error('Media file exceeds the 12MB limit.')
  }

  const mime = (file.mimetype || '').toLowerCase()
  if (!ALLOWED_MIME.has(mime)) {
    throw new Error(`Disallowed media type: ${mime || 'unknown'}`)
  }

  const name = file.name || ''
  if (FORBIDDEN_EXT.test(name) || name.includes('..')) {
    throw new Error('Unsafe media filename.')
  }

  return data
}