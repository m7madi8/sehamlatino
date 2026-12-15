'use client'

import React, { useEffect, useRef, useState } from 'react'

import type { GiftCopy, GiftLocale } from './copy'

type Props = {
  code: string
  copy: GiftCopy
  locale: GiftLocale
  onClose: () => void
}

/**
 * Shows the redemption code in a native modal <dialog> (focus trap, Esc, inert background for free).
 * The code only lives in this component's props while open; the parent clears it on close.
 */
export function GiftCodeModal({ code, copy, locale, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    // No close() in cleanup: React StrictMode re-runs effects and a close here would dismiss the modal.
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2200)
    return () => window.clearTimeout(timer)
  }, [copied])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      // Clipboard can be blocked (insecure context / permissions): select the code so Ctrl/Cmd+C works.
      const node = document.getElementById('gl-code-value')
      if (node) {
        const range = document.createRange()
        range.selectNodeContents(node)
        const selection = window.getSelection()
        selection?.removeAllRanges()
        selection?.addRange(range)
      }
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="gl-modal"
      lang={locale}
      dir={copy.dir}
      aria-labelledby="gl-modal-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current?.close()
      }}
    >
      <div className="gl-modal__body">
        <button
          type="button"
          className="gl-modal__close"
          onClick={() => dialogRef.current?.close()}
          aria-label={copy.modalClose}
        >
          <span aria-hidden="true">×</span>
        </button>
        <h2 id="gl-modal-title" className="gl-modal__title">
          {copy.modalTitle}
        </h2>
        <p className="gl-modal__text">{copy.modalBody}</p>
        <p id="gl-code-value" className="gl-modal__code">
          {code}
        </p>
        <button type="button" className="gl-modal__copy" data-copied={copied} onClick={handleCopy}>
          {copied ? copy.modalCopied : copy.modalCopy}
        </button>
        <span className="gl-sr" role="status" aria-live="polite">
          {copied ? copy.modalCopied : ''}
        </span>
        <p className="gl-modal__foot">{copy.modalFoot}</p>
      </div>
    </dialog>
  )
}
