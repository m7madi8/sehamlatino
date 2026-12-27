import { describe, expect, it } from 'vitest'

import { dispatchAcademyV1 } from '@/server/academy-v1/dispatch-academy-v1'
import { matchAcademyV1Route } from '@/server/academy-v1/match-academy-route'

describe('academy v1 dispatch', () => {
  it('matches namespace root', () => {
    expect(matchAcademyV1Route([])?.entry.pattern).toEqual([])
  })

  it('matches registration-requests POST path', () => {
    const m = matchAcademyV1Route(['registration-requests'])
    expect(m?.params).toEqual({})
  })

  it('matches support-requests POST path', () => {
    const m = matchAcademyV1Route(['support-requests'])
    expect(m?.entry.pattern).toEqual(['support-requests'])
    expect(m?.params).toEqual({})
  })

  it('matches gifts/checkout to the literal checkout route', () => {
    const m = matchAcademyV1Route(['gifts', 'checkout'])
    expect(m?.entry.pattern).toEqual(['gifts', 'checkout'])
    expect(m?.params).toEqual({})
  })

  it('matches an ordinary gift slug to the parameter route', () => {
    const m = matchAcademyV1Route(['gifts', 'birthday-gift'])
    expect(m?.entry.pattern).toEqual(['gifts', ':slug'])
    expect(m?.params).toEqual({ slug: 'birthday-gift' })
  })

  it('returns 404 for unknown segment path', async () => {
    const res = await dispatchAcademyV1(
      new Request('http://localhost/api/academy/v1/no/such/deep'),
      ['no', 'such', 'deep'],
    )
    expect(res.status).toBe(404)
  })

  it('returns 405 when method missing on known route', async () => {
    const res = await dispatchAcademyV1(new Request('http://localhost/api/academy/v1/auth/login'), ['auth', 'login'])
    expect(res.status).toBe(405)
  })
})
