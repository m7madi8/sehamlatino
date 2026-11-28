import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

const appEnv = process.env.APP_ENV ?? 'development'
const dockerStandalone = process.env.NEXT_OUTPUT_STANDALONE === 'true'

const nextConfig: NextConfig = {
  ...(dockerStandalone ? { output: 'standalone' as const } : {}),
  async headers() {
    if (appEnv !== 'production' && appEnv !== 'staging') {
      return []
    }
    const { buildProductionSecurityHeaders } = await import('./src/lib/security-headers')
    const securityHeaders = buildProductionSecurityHeaders(
      appEnv as 'production' | 'staging' | 'development' | 'test',
    )
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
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
