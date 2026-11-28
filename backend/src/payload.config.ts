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
import { CheckoutIdempotency } from './collections/CheckoutIdempotency'
import { LessonProgress } from './collections/LessonProgress'
import { GiftProducts } from './collections/GiftProducts'
import { GiftVouchers } from './collections/GiftVouchers'
import { NotificationOutbox } from './collections/NotificationOutbox'
import { AcademySettings } from './globals/AcademySettings'
import { ADMIN_COOKIE_PREFIX } from './lib/constants'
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
    NotificationOutbox,
    Orders,
    Payments,
    Refunds,
    CheckoutIdempotency,
    SecurityAuditLogs,
    Media,
  ],
  cors: getAllowedOrigins(),
  csrf: getAllowedOrigins(),
  editor: lexicalEditor(),
  secret: env.PAYLOAD_SECRET,
  serverURL: env.SERVER_URL,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: env.DATABASE_URL,
      max: env.DATABASE_POOL_MAX,
    },
    migrationDir: path.resolve(dirname, 'migrations'),
  }),
  sharp,
  plugins: [...buildPayloadStoragePlugins(env)],
})