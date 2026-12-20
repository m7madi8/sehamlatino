'use client'

import React from 'react'

import type { GiftCopy } from './copy'
import type { GiftReadyDto } from './gift-api'

type Props = {
  copy: GiftCopy
  gift: GiftReadyDto
  code: string | null
  codeError: string | null
  continueError: string | null
  busyContinue: boolean
  onContinue: () => void
  onRetryCode: () => void
  headingRef: React.Ref<HTMLHeadingElement>
}

/**
 * The opened gift is the approved still-life: envelope, cream card, wax seal, silk.
 * Names, the one-time code, and continue live in the burgundy panel from that composition.
 * The code is held only in memory for this view — never written to the URL or storage.
 */
export function GiftReceiveCard({
  copy,
  gift,
  code,
  codeError,
  continueError,
  busyContinue,
  onContinue,
  onRetryCode,
  headingRef,
}: Props) {
  return (
    <article className="gl-still gl-reveal" aria-labelledby="gl-card-title">
      <div className="gl-still__frame">
      <img
        className="gl-still__photo"
        src="/img/content/gift-receive-still.jpg"
        alt="Seham Latino — Dance · Love · Grow"
        width={1024}
        height={768}
      />
      <div className="gl-still__panel">
        <h1 id="gl-card-title" className="gl-still__title" ref={headingRef} tabIndex={-1}>
          {gift.giftTitle}
        </h1>
        <p className="gl-still__names">
          <span>{gift.recipientName ? copy.sealedTo(gift.recipientName) : copy.sealedAnonymousTo}</span>
          {gift.senderName ? <span>{copy.sealedFrom(gift.senderName)}</span> : null}
        </p>
        {gift.giftMessage ? <p className="gl-still__note">{gift.giftMessage}</p> : null}
        <p className="gl-still__code-label">{copy.codeLabel}</p>
        {code ? (
          <p className="gl-still__code" dir="ltr" translate="no">
            {code}
          </p>
        ) : (
          <p className="gl-still__code gl-still__code--pending" dir="ltr">
            {codeError ? '' : copy.codePending}
          </p>
        )}
        {codeError ? (
          <button type="button" className="gl-still__retry" onClick={onRetryCode}>
            {copy.retry}
          </button>
        ) : null}
        <button
          type="button"
          className="gl-btn gl-btn--ivory"
          onClick={onContinue}
          disabled={busyContinue}
        >
          {busyContinue ? copy.receiving : copy.continueLabel}
        </button>
      </div>
      </div>
      {continueError || codeError ? (
        <p className="gl-still__error" role="alert">
          {continueError || codeError}
        </p>
      ) : null}
    </article>
  )
}
