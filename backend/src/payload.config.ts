import 'dotenv/config'

import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Students } from './collections/Students'
import { SecurityAuditLogs } from './collections/SecurityAuditLogs'
import { Courses } from './collections/Courses'
import { Lessons } from './collections/Lessons'
import { Enrollments } from './collections/Enrollments'
import { Orders } from './collections/Orders'
import { Payments } from './collections/Payments'
import { Refunds } from './collections/Refunds'
import { CommerceInvoices } from './collections/CommerceInvoices'
import { CheckoutIdempotency } from './collections/CheckoutIdempotency'
import { LessonProgress } from './collections/LessonProgress'
import { GiftProducts } from './collections/GiftProducts'
import { GiftVouchers } from './collections/GiftVouchers'
import { NotificationOutbox } from './collections/NotificationOutbox'
import { PrivateLessonOfferings } from './collections/PrivateLessonOfferings'
import { PrivateLessonRequests } from './collections/PrivateLessonRequests'
import { AcademySettings } from './globals/AcademySettings'
import { ADMIN_COOKIE_PREFIX } from './lib/constants'
import { buildPgPoolConfig, isLocalDatabaseUrl, sanitizeDatabaseError } from './lib/database-connection'
import { buildPayloadStoragePlugins } from './lib/media-storage'
import { getAllowedOrigins, getEnv } from './lib/env'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const env = getEnv()

export default buildConfig({
  cookiePrefix: ADMIN_COOKIE_PREFIX,
  localization: {
    locales: [
      { label: 'Arabic', code: 'ar', rtl: true },
      { label: 'English', code: 'en' },
    ],
    defaultLocale: 'ar',
    fallback: true,
  },
  admin: {
    user: Users.slug,
    meta: {
      title: 'SEHAM Academy OS',
      titleSuffix: ' — نظام إدارة أكاديمية سهام',
      description: 'Seham Latino Academy management platform',
      defaultOGImageType: 'off',
      icons: [
        {
          rel: 'icon',
          type: 'image/png',
          url: '/brand/favicon.png',
        },
      ],
    },
    components: {
      graphics: {
        Logo: '/admin-branding/Logo',
        Icon: '/admin-branding/Icon',
      },
      beforeLogin: ['/admin-branding/LoginWelcome'],
      beforeDashboard: ['/admin-branding/DashboardNote'],
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  globals: [AcademySettings],
  collections: [
    Users,
    Students,
    Courses,
    Lessons,
    Enrollments,
    LessonProgress,
    GiftProducts,
    GiftVouchers,
    PrivateLessonOfferings,
    PrivateLessonRequests,
    NotificationOutbox,
    Orders,
    Payments,
    Refunds,
    CommerceInvoices,
    CheckoutIdempotency,
    SecurityAuditLogs,
    Media,
  ],
  cors: getAllowedOrigins(),
  csrf: getAllowedOrigins(),
  editor: lexicalEditor(),
  secret: env.PAYLOAD_SECRET,
  serverURL: env.SERVER_URL,
  onInit: async (payload) => {
    const pool = payload.db?.pool as
      | { on?: (event: 'error', listener: (err: Error) => void) => void }
      | undefined
    pool?.on?.('error', (err) => {
      payload.logger.error({
        msg: 'PostgreSQL pool error',
        err: sanitizeDatabaseError(err.message),
      })
    })
  },
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: buildPgPoolConfig(env.DATABASE_URL, process.env),
    migrationDir: path.resolve(dirname, 'migrations'),
    // Remote and deployed databases, including Neon, never receive automatic schema push.
    push: env.DATABASE_SCHEMA_PUSH,
    disableCreateDatabase: !isLocalDatabaseUrl(env.DATABASE_URL),
  }),
  sharp,
  plugins: [...buildPayloadStoragePlugins(env)],
})