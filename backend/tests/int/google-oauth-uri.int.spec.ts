import { describe, expect, it } from 'vitest'

import { getGoogleOAuthRedirectUri, oauthTokensEqual } from '@/lib/google-oauth'

describe('Google OAuth redirect URI helpers', () => {
  it('builds the callback path from SERVER_URL only', () => {
    expect(getGoogleOAuthRedirectUri('http://localhost:3000')).toBe(
      'http://localhost:3000/api/academy/v1/auth/google/callback',
    )
    expect(getGoogleOAuthRedirectUri('https://sehamlatino.com/')).toBe(
      'https://sehamlatino.com/api/academy/v1/auth/google/callback',
    )
    expect(getGoogleOAuthRedirectUri('https://admin.sehamlatino.com')).toBe(
      'https://admin.sehamlatino.com/api/academy/v1/auth/google/callback',
    )
  })

  it('compares OAuth tokens safely', () => {
    expect(oauthTokensEqual('abc123', 'abc123')).toBe(true)
    expect(oauthTokensEqual('abc123', 'abc124')).toBe(false)
    expect(oauthTokensEqual('short', 'longer-value')).toBe(false)
  })
})
