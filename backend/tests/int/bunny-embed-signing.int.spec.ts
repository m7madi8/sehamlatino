// @vitest-environment node
import { createHash } from 'node:crypto'

import { signBunnyEmbedUrl } from '@/lib/bunny-playback'

import { describe, it, expect } from 'vitest'

/** Official Bunny Stream embed token example (documentation vector). */
describe('Bunny embed view token signing', () => {
  it('matches SHA256_HEX(key + videoId + expires) from Bunny Stream token authentication docs', () => {
    const tokenAuthKey = '4742a81b-bf15-42fe-8b1c-8fcb9024c550'
    const videoId = '32d140e2-9faa-48c2-914f-c933698060d3'
    const libraryId = '759'
    const expires = 1623440202

    const expected = createHash('sha256')
      .update(`${tokenAuthKey}${videoId}${expires}`)
      .digest('hex')

    const url = signBunnyEmbedUrl({
      libraryId,
      videoId,
      tokenAuthKey,
      expiresUnixSeconds: expires,
    })

    const parsed = new URL(url)
    expect(parsed.hostname).toBe('player.mediadelivery.net')
    expect(parsed.pathname).toBe(`/embed/${libraryId}/${videoId}`)
    expect(parsed.searchParams.get('expires')).toBe(String(expires))
    expect(parsed.searchParams.get('token')).toBe(expected)
  })
})