'use client'

import Image from 'next/image'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { GiftCopy, GiftLocale } from './copy'
import { getGiftCopy } from './copy'
import { GiftReceiveCard } from './GiftReceiveCard'
import {
  continueToRedeem,
  fetchGift,
  GiftApiError,
  openGift,
  revealGiftCode,
  type GiftReadyDto,
} from './gift-api'

type QuietState = 'invalid' | 'unpaid' | 'expired' | 'revoked' | 'already_redeemed'
type View =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'quiet'; state: QuietState }
  | { kind: 'gift'; gift: GiftReadyDto }

type Phase = 'sealed' | 'opened'
type Busy = 'open' | 'continue' | null

const REDEEM_INTENT_KEY = 'seham.purchase.intent'

const QUIET_CODES = new Set<string>(['invalid', 'unpaid', 'expired', 'revoked', 'already_redeemed'])

function isQuietState(code: string): code is QuietState {
  return QUIET_CODES.has(code)
}

function messageFor(err: unknown, copy: GiftCopy): string {
  if (err instanceof GiftApiError) {
    if (err.status === 0) return copy.errors.network
    if (err.status === 429) return copy.errors.rate_limited
    return copy.errors[err.code] ?? copy.errors.unknown
  }
  return copy.errors.unknown
}

function rememberRedeemReturn(path: string, locale: GiftLocale): void {
  try {
    sessionStorage.setItem(
      REDEEM_INTENT_KEY,
      JSON.stringify({ next: path, courseSlug: '', locale, at: Date.now() }),
    )
  } catch {
    // Private mode still returns through the allow-listed ?next= path on the account page.
  }
}

async function hasStudentSession(): Promise<boolean> {
  try {
    const res = await fetch('/api/academy/v1/auth/me', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    return res.ok
  } catch {
    return false
  }
}

type Props = {
  token: string
  locale: GiftLocale
  /** Set by the server when the token is structurally invalid, so no API call is wasted. */
  tokenWellFormed: boolean
}

export function GiftExperience({ token, locale, tokenWellFormed }: Props) {
  const copy = useMemo(() => getGiftCopy(locale), [locale])
  const [view, setView] = useState<View>(
    tokenWellFormed ? { kind: 'loading' } : { kind: 'quiet', state: 'invalid' },
  )
  const [phase, setPhase] = useState<Phase>('sealed')
  const [busy, setBusy] = useState<Busy>(null)
  const [continueError, setContinueError] = useState<string | null>(null)
  const [codeError, setCodeError] = useState<string | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [revealAttempt, setRevealAttempt] = useState(0)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Load the preview (never contains the code).
  useEffect(() => {
    if (!tokenWellFormed) return
    const controller = new AbortController()
    fetchGift(token, locale, controller.signal)
      .then((gift) => {
        if (gift.state === 'ready') {
          setView({ kind: 'gift', gift })
          setPhase(gift.opened ? 'opened' : 'sealed')
        } else {
          setView({ kind: 'quiet', state: gift.state })
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setView({ kind: 'failed', message: messageFor(err, copy) })
      })
    return () => controller.abort()
  }, [token, locale, tokenWellFormed, copy, loadAttempt])

  // Move focus to the heading when the letter appears (screen-reader and keyboard continuity).
  useEffect(() => {
    if (phase === 'opened') headingRef.current?.focus()
  }, [phase])

  const handleFailure = useCallback(
    (err: unknown) => {
      if (err instanceof GiftApiError && isQuietState(err.code)) {
        setView({ kind: 'quiet', state: err.code })
        return
      }
      setContinueError(messageFor(err, copy))
    },
    [copy],
  )

  const handleOpen = useCallback(async () => {
    if (busy) return
    setBusy('open')
    setContinueError(null)
    try {
      await openGift(token, locale)
      setPhase('opened')
    } catch (err) {
      handleFailure(err)
    } finally {
      setBusy(null)
    }
  }, [busy, token, locale, handleFailure])

  // Showing the code does not redeem it. The plaintext stays in component state only.
  useEffect(() => {
    if (phase !== 'opened' || view.kind !== 'gift' || code) return
    let cancelled = false
    setCodeError(null)
    revealGiftCode(token, locale)
      .then((coupon) => {
        if (!cancelled) setCode(coupon.code)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof GiftApiError && isQuietState(err.code)) {
          setView({ kind: 'quiet', state: err.code })
          return
        }
        setCodeError(messageFor(err, copy))
      })
    return () => {
      cancelled = true
    }
  }, [phase, view.kind, code, token, locale, copy, revealAttempt])

  const handleContinue = useCallback(async () => {
    if (busy) return
    setBusy('continue')
    setContinueError(null)
    try {
      const path = await continueToRedeem(token, locale)
      const signedIn = await hasStudentSession()
      if (!signedIn) {
        rememberRedeemReturn(path, locale)
        const account = locale === 'en' ? '/en/account.html' : '/account.html'
        window.location.assign(`${account}?next=${encodeURIComponent(path)}`)
        return
      }
      window.location.assign(path)
    } catch (err) {
      handleFailure(err)
      setBusy(null)
    }
  }, [busy, token, locale, handleFailure])

  const brand = (
    <Image
      className="gl__brand"
      src="/brand/seham-logo-ink.png"
      alt={copy.brand}
      width={243}
      height={150}
      style={{ width: 112, height: 'auto' }}
      priority
    />
  )

  return (
    <>
      <div className="gl__stage" data-card={phase === 'opened' ? 'open' : undefined} aria-busy={view.kind === 'loading'}>
        {phase === 'opened' ? null : brand}

        {view.kind === 'loading' ? (
          <div className="gl-loading" role="status">
            <div className="gl-loading__bar" aria-hidden="true" />
            <span>{copy.loading}</span>
          </div>
        ) : null}

        {view.kind === 'failed' ? (
          <div className="gl-state">
            <p role="alert">{view.message}</p>
            <button
              type="button"
              className="gl-btn gl-btn--gold"
              onClick={() => {
                setView({ kind: 'loading' })
                setLoadAttempt((n) => n + 1)
              }}
            >
              {copy.retry}
            </button>
          </div>
        ) : null}

        {view.kind === 'quiet' ? (
          <div className="gl-state gl-reveal">
            <h1 className="gl__display" style={{ fontSize: 'clamp(1.8rem, 6vw, 2.5rem)' }}>
              {copy.states[view.state].title}
            </h1>
            <hr className="gl__rule" />
            <p>{copy.states[view.state].body}</p>
            <a className="gl-btn gl-btn--gold" href={copy.homeHref}>
              {copy.homeCta}
            </a>
          </div>
        ) : null}

        {view.kind === 'gift' && phase !== 'opened' ? (
          <section className="gl-welcome gl-reveal">
            <p className="gl__kicker">SEHAM LATINO</p>
            <h1 className="gl__display">{copy.welcomeTitle}</h1>
            <p className="gl-welcome__line">{copy.sealedKicker}</p>
            <p className="gl-welcome__line">
              {view.gift.recipientName ? copy.sealedTo(view.gift.recipientName) : copy.sealedAnonymousTo}
            </p>
            {view.gift.senderName ? (
              <p className="gl-welcome__line">{copy.sealedFrom(view.gift.senderName)}</p>
            ) : null}
            <button
              type="button"
              className="gl-btn gl-btn--primary"
              onClick={handleOpen}
              disabled={busy !== null}
            >
              {busy === 'open' ? copy.receiving : copy.receiveGift}
            </button>
            <p className="gl-welcome__error" role="alert">
              {continueError || ''}
            </p>
          </section>
        ) : null}

        {view.kind === 'gift' && phase === 'opened' ? (
          <GiftReceiveCard
            copy={copy}
            gift={view.gift}
            code={code}
            codeError={codeError}
            continueError={continueError}
            busyContinue={busy === 'continue'}
            onContinue={handleContinue}
            onRetryCode={() => setRevealAttempt((n) => n + 1)}
            headingRef={headingRef}
          />
        ) : null}
      </div>
    </>
  )
}
