import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

import { buildProductionSecurityHeaders } from './src/lib/security-headers'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

const appEnv = process.env.APP_ENV ?? 'development'
const dockerStandalone = process.env.NEXT_OUTPUT_STANDALONE === 'true'

const nextConfig: NextConfig = {
  serverExternalPackages: [
    'react-dom',
    '@sparticuz/chromium',
    'playwright-core',
    'puppeteer-core',
  ],
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  ...(dockerStandalone ? { output: 'standalone' as const } : {}),
  /** Populated at build time by studio:sync-public; must ship inside serverless traces. */
  outputFileTracingIncludes: {
    '/**': [
      './studio-html-mirror/**/*',
      './src/invoice/assets/**/*',
      './node_modules/@sparticuz/chromium/**',
    ],
  },
  async headers() {
    /** Gift links are private bearer URLs: no Referer leakage, no caching, no indexing (all envs). */
    const giftLandingHeaders = {
      source: '/gift/:token',
      headers: [
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
      ],
    }
    if (appEnv !== 'production' && appEnv !== 'staging') {
      return [giftLandingHeaders]
    }
    const securityHeaders = buildProductionSecurityHeaders(
      appEnv as 'production' | 'staging' | 'development' | 'test',
    )
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      // Declared last so its Referrer-Policy wins over the global one.
      giftLandingHeaders,
    ]
  },
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
      {
        pathname: '/brand/**',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
