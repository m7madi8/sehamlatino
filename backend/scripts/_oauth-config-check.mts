/**
 * Prints OAuth configuration metadata only (never secret values).
 * Usage: npx tsx scripts/_oauth-config-check.mts
 */
import { config as loadEnv } from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
loadEnv({ path: resolve(root, '.env') })

const { getEnv } = await import('../src/lib/env.ts')
const { getGoogleOAuthConfig, getGoogleOAuthRedirectUri, isGoogleOAuthCredentialShape } =
  await import('../src/lib/google-oauth.ts')

const env = getEnv()
const present = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
const shaped =
  present &&
  isGoogleOAuthCredentialShape(env.GOOGLE_CLIENT_ID!, env.GOOGLE_CLIENT_SECRET!)
const cfg = getGoogleOAuthConfig()

console.log(
  JSON.stringify(
    {
      APP_ENV: env.APP_ENV,
      SERVER_URL: env.SERVER_URL,
      FRONTEND_URL: env.FRONTEND_URL,
      TRUSTED_ORIGINS: env.TRUSTED_ORIGINS,
      google_client_id_present: Boolean(env.GOOGLE_CLIENT_ID),
      google_client_secret_present: Boolean(env.GOOGLE_CLIENT_SECRET),
      google_client_id_chars: env.GOOGLE_CLIENT_ID?.length ?? 0,
      google_client_secret_chars: env.GOOGLE_CLIENT_SECRET?.length ?? 0,
      google_credential_shape_ok: shaped,
      google_oauth_config_active: Boolean(cfg),
      required_authorized_redirect_uri: getGoogleOAuthRedirectUri(env.SERVER_URL),
      initiate_url: `${env.SERVER_URL}/api/academy/v1/auth/google`,
      initiate_with_next_example: `${env.SERVER_URL}/api/academy/v1/auth/google?next=/library.html`,
    },
    null,
    2,
  ),
)
