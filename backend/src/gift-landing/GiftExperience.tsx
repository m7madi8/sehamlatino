'use client'

import Image from 'next/image'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { GiftCopy, GiftLocale } from './copy'
import { getGiftCopy } from './copy'
import { GiftCodeModal } from './GiftCodeModal'
import { GiftEnvelope } from './GiftEnvelope'
import {
  continueToRedeem,
  fetchGift,
  GiftApiError,
  openGift,
  revealGiftCode,
  type GiftReadyDto,
} from './gift-api'

type QuietState = 'invalid' | 'expired' | 'revoked' | 'already_redeemed'
type View =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'quiet'; state: QuietState }
  | { kind: 'gift'; gift: GiftReadyDto }

type Phase = 'sealed' | 'opening' | 'opened'
type Busy = 'open' | 'reveal' | 'continue' | null

/** Total time of the CSS opening choreography (seal → flap → letter → envelope leaves). */
const OPEN_ANIMATION_MS = 2400

const QUIET_CODES = new Set<string>(['invalid', 'expired', 'revoked', 'already_redeemed'])

function isQuietState(code: string): code is QuietState {
  return QUIET_CODES.has(code)
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function messageFor(err: unknown, copy: GiftCopy): string {
  if (err instanceof GiftApiError) {
    if (err.status === 0) return copy.errors.network
    if (err.status === 429) return copy.errors.rate_limited
    return copy.errors[err.code] ?? copy.errors.unknown
  }
  return copy.errors.unknown
}

function formatDate(iso: string, locale: GiftLocale): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en-GB', {
    dateStyle: 'long',
  }).format(new Date(iso))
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
  const [error, setError] = useState<string | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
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
      setError(messageFor(err, copy))
    },
    [copy],
  )

  const handleOpen = useCallback(async () => {
    if (busy) return
    setBusy('open')
    setError(null)
    setPhase('opening')
    const wait = new Promise<void>((resolve) =>
      window.setTimeout(resolve, prefersReducedMotion() ? 0 : OPEN_ANIMATION_MS),
    )
    try {
      await Promise.all([openGift(token, locale), wait])
      setPhase('opened')
    } catch (err) {
      setPhase('sealed')
      handleFailure(err)
    } finally {
      setBusy(null)
    }
  }, [busy, token, locale, handleFailure])

  const handleReveal = useCallback(async () => {
    if (busy) return
    setBusy('reveal')
    setError(null)
    try {
      const coupon = await revealGiftCode(token, locale)
      setCode(coupon.code)
    } catch (err) {
      handleFailure(err)
    } finally {
      setBusy(null)
    }
  }, [busy, token, locale, handleFailure])

  const handleContinue = useCallback(async () => {
    if (busy) return
    setBusy('continue')
    setError(null)
    try {
      const path = await continueToRedeem(token, locale)
      window.location.assign(path)
    } catch (err) {
      handleFailure(err)
      setBusy(null)
    }
  }, [busy, token, locale, handleFailure])

  const brand = (
    <Image
      className="gl__brand"
      src="/brand/seham-logo-champagne.png"
      alt={copy.brand}
      width={243}
      height={150}
      style={{ width: 112, height: 'auto' }}
      priority
    />
  )

  return (
    <>
      <div className="gl__stage" aria-busy={view.kind === 'loading'}>
        {brand}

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
          <>
            <div className="gl-reveal" style={{ display: 'contents' }}>
              <h1 className="gl__display" style={{ fontSize: 'clamp(2rem, 7vw, 2.9rem)' }}>
                {copy.sealedKicker}
              </h1>
              {view.gift.senderName ? (
                <p className="gl__kicker">{copy.sealedFrom(view.gift.senderName)}</p>
              ) : null}
            </div>
            <GiftEnvelope
              phase={phase === 'opening' ? 'opening' : 'sealed'}
              copy={copy}
              recipientName={view.gift.recipientName}
              senderName={view.gift.senderName}
              busy={busy === 'open'}
              onOpen={handleOpen}
            />
            <p className="gl-hint" aria-live="polite">
              {phase === 'opening' ? copy.opening : error ? '' : copy.sealHint}
            </p>
            {error ? (
              <p className="gl-hint" role="alert" style={{ color: '#f0b3ba' }}>
                {error}
              </p>
            ) : null}
          </>
        ) : null}

        {view.kind === 'gift' && phase === 'opened' ? (
          <article className="gl-letter gl-reveal">
            <p className="gl__kicker">{copy.openedKicker(view.gift.senderName)}</p>
            <h1 className="gl-letter__title" ref={headingRef} tabIndex={-1}>
              {view.gift.giftTitle}
            </h1>
            <p className="gl-letter__to">{copy.greeting(view.gift.recipientName)}</p>

            {view.gift.giftMessage ? (
              <blockquote className="gl-letter__note">
                <span className="gl-letter__note-label">{copy.messageLabel}</span>
                <p>{view.gift.giftMessage}</p>
              </blockquote>
            ) : null}

            {view.gift.expiresAt ? (
              <p className="gl-letter__valid">
                {copy.validUntil(formatDate(view.gift.expiresAt, locale))}
              </p>
            ) : null}

            <div className="gl-letter__actions">
              <button
                type="button"
                className="gl-btn gl-btn--primary"
                onClick={handleContinue}
                disabled={busy !== null}
              >
                {busy === 'continue' ? copy.redeeming : copy.redeemNow}
              </button>
              <button
                type="button"
                className="gl-link"
                onClick={handleReveal}
                disabled={busy !== null}
              >
                {busy === 'reveal' ? copy.revealing : copy.showCode}
              </button>
              <p className="gl-error" role="alert">
                {error}
              </p>
            </div>
          </article>
        ) : null}
      </div>

      {code ? (
        <GiftCodeModal code={code} copy={copy} locale={locale} onClose={() => setCode(null)} />
      ) : null}
    </>
  )
}
