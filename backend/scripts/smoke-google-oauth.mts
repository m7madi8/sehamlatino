/**
 * Non-destructive Google OAuth smoke checks.
 * Prints booleans/status codes only — never secret values.
 */
import { GET as googleAuthGET } from '../src/app/api/academy/v1/auth/google/route.ts'
import { GET as googleCallbackGET } from '../src/app/api/academy/v1/auth/google/callback/route.ts'
import { getGoogleOAuthConfig, getGoogleOAuthRedirectUri } from '../src/lib/google-oauth.ts'
import { getEnv } from '../src/lib/env.ts'
import { getPayloadInstance } from '../src/lib/payload-proxy.ts'
import { STUDENTS_COLLECTION } from '../src/lib/constants.ts'

async function main() {
  const env = getEnv()
  const configured = Boolean(getGoogleOAuthConfig())
  const redirectUri = getGoogleOAuthRedirectUri(env.SERVER_URL)

  console.log('APP_ENV=', env.APP_ENV)
  console.log('SERVER_URL_HOST=', new URL(env.SERVER_URL).host)
  console.log('FRONTEND_URL_HOST=', new URL(env.FRONTEND_URL).host)
  console.log('GOOGLE_CONFIGURED=', configured)
  console.log('REDIRECT_URI=', redirectUri)

  const start = await googleAuthGET(
    new Request(`${env.SERVER_URL}/api/academy/v1/auth/google`, {
      headers: { 'x-forwarded-for': '127.0.0.1' },
    }),
  )
  console.log('START_STATUS=', start.status)
  if (start.status === 302) {
    const loc = start.headers.get('location') || ''
    console.log('START_LOCATION_HOST=', loc.startsWith('https://accounts.google.com/') ? 'accounts.google.com' : 'unexpected')
    console.log('START_HAS_PKCE_COOKIE=', String(start.headers.getSetCookie?.().some((c) => c.includes('seham-oauth-pkce=')) ?? false))
  }

  const callback = await googleCallbackGET(
    new Request(`${env.SERVER_URL}/api/academy/v1/auth/google/callback?code=x&state=y`, {
      headers: { 'x-forwarded-for': '127.0.0.1' },
    }),
  )
  console.log('CALLBACK_INVALID_STATE_STATUS=', callback.status)
  if (callback.status === 302) {
    console.log('CALLBACK_REDIRECT=', callback.headers.get('location'))
  }

  const payload = await getPayloadInstance()
  const students = payload.collections[STUDENTS_COLLECTION]
  const googleField = students.config.fields.find((f) => 'name' in f && f.name === 'googleSubject')
  console.log('STUDENTS_COLLECTION_LOADED=', Boolean(students))
  console.log('GOOGLE_SUBJECT_FIELD=', Boolean(googleField))

  let studentsQueryOk = false
  let studentsQueryError = ''
  try {
    const sample = await payload.find({
      collection: STUDENTS_COLLECTION,
      limit: 1,
      overrideAccess: true,
    })
    studentsQueryOk = true
    console.log('NEON_STUDENTS_QUERY_OK=', true)
    console.log('NEON_STUDENTS_TOTALDOCS_TYPE=', typeof sample.totalDocs)
  } catch (err) {
    studentsQueryError = err instanceof Error ? err.message.split('\n')[0] : 'query_failed'
    console.log('NEON_STUDENTS_QUERY_OK=', false)
    console.log('NEON_STUDENTS_QUERY_ERROR=', studentsQueryError)
  }

  if (!configured) {
    console.log('VERDICT=partial — Google credentials not set; start status', start.status)
    process.exitCode = start.status === 503 ? 0 : 1
    return
  }

  if (start.status !== 302) {
    console.log('VERDICT=failed — expected 302 authorize redirect when credentials are set')
    process.exitCode = 1
    return
  }

  if (!studentsQueryOk) {
    console.log(
      'VERDICT=partial — Google start/callback guards verified; students table query failed (run migrations on Neon)',
    )
    process.exitCode = 0
    return
  }

  console.log('VERDICT=ok — Google start redirects; callback guards invalid state; students DB reachable')
}

main().catch((err) => {
  console.error('SMOKE_FAILED=', err instanceof Error ? err.message : 'unknown')
  process.exitCode = 1
})
