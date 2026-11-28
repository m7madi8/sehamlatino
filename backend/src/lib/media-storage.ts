import type { Plugin } from 'payload'
import { s3Storage } from '@payloadcms/storage-s3'

import type { AcademyEnv } from '@/lib/env'
import { isDeployedEnvironment } from '@/lib/app-env'

export type MediaStorageMode = 'local' | 's3'

export function parseMediaStorageMode(raw: string | undefined, appEnv: AcademyEnv['APP_ENV']): MediaStorageMode {
  const fallback = isDeployedEnvironment(appEnv) ? 's3' : 'local'
  const mode = (raw?.trim() || fallback).toLowerCase()
  if (mode === 'local' || mode === 's3') {
    return mode
  }
  throw new Error('[Seham Academy OS] MEDIA_STORAGE_MODE must be "local" or "s3".')
}

export function isObjectStorageConfigured(env: Pick<
  AcademyEnv,
  'S3_BUCKET' | 'S3_ACCESS_KEY_ID' | 'S3_SECRET_ACCESS_KEY'
>): boolean {
  return Boolean(env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY)
}

export function buildPayloadStoragePlugins(env: AcademyEnv): Plugin[] {
  if (env.MEDIA_STORAGE_MODE !== 's3' || !isObjectStorageConfigured(env)) {
    return []
  }

  const plugins: Plugin[] = [
    s3Storage({
      collections: {
        media: {
          prefix: env.S3_MEDIA_PREFIX ?? 'academy/media',
          generateFileURL: env.S3_PUBLIC_BASE_URL
            ? ({ filename, prefix }) => {
                const base = env.S3_PUBLIC_BASE_URL!.replace(/\/$/, '')
                const key = [prefix, filename].filter(Boolean).join('/')
                return `${base}/${key}`
              }
            : undefined,
        },
      },
      bucket: env.S3_BUCKET!,
      config: {
        credentials: {
          accessKeyId: env.S3_ACCESS_KEY_ID!,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
        },
        region: env.S3_REGION ?? 'auto',
        ...(env.S3_ENDPOINT
          ? {
              endpoint: env.S3_ENDPOINT,
              forcePathStyle: true,
            }
          : {}),
      },
    }),
  ]

  return plugins
}

export function mediaIntegrationState(env: AcademyEnv): 'not_configured' | 'configured' | 'local_only' {
  if (env.MEDIA_STORAGE_MODE === 's3' && isObjectStorageConfigured(env)) {
    return 'configured'
  }
  if (env.MEDIA_STORAGE_MODE === 'local' && !isDeployedEnvironment(env.APP_ENV)) {
    return 'local_only'
  }
  return 'not_configured'
}