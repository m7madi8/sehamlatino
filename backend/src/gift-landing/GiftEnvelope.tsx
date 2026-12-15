'use client'

import React from 'react'

import type { GiftCopy } from './copy'

export type EnvelopePhase = 'sealed' | 'opening'

type Props = {
  phase: EnvelopePhase
  copy: GiftCopy
  recipientName: string | null
  senderName: string | null
  busy: boolean
  onOpen: () => void
}

/** Brand seal: a faceted diamond — the same motif used as the section divider across the studio site. */
function SealMark() {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M16 3 29 16 16 29 3 16Z" stroke="currentColor" strokeWidth="1.5" />
      <path d="M16 9 23 16 16 23 9 16Z" stroke="currentColor" strokeWidth="1.2" opacity="0.7" />
      <circle cx="16" cy="16" r="1.6" fill="currentColor" />
    </svg>
  )
}

export function GiftEnvelope({ phase, copy, recipientName, senderName, busy, onOpen }: Props) {
  return (
    <div className="gl-env" data-phase={phase}>
      <div className="gl-env__back" />

      <div className="gl-env__letter" aria-hidden="true">
        <p className="gl-env__letter-line">
          {recipientName ? copy.sealedTo(recipientName) : copy.sealedAnonymousTo}
        </p>
        {senderName ? <p className="gl-env__letter-sub">{copy.sealedFrom(senderName)}</p> : null}
      </div>

      <div className="gl-env__pocket" />
      <div className="gl-env__flap" />
      <div className="gl-env__edge" />

      <button
        type="button"
        className="gl-seal"
        onClick={onOpen}
        disabled={busy || phase === 'opening'}
        aria-label={copy.sealButton}
      >
        <SealMark />
      </button>

      <div className="gl-sparks" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
    </div>
  )
}
