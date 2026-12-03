'use client'

import { TriangleAlert } from 'lucide-react'
import React, { useEffect, useId, useRef } from 'react'

import { Button } from '@/academy-os/components/ui/Button'

type Props = {
  open: boolean
  title: string
  text?: React.ReactNode
  confirmLabel: string
  cancelLabel: string
  tone?: 'default' | 'danger'
  pending?: boolean
  /** Extra fields (for example a reason input) rendered inside the dialog. */
  children?: React.ReactNode
  confirmDisabled?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Native <dialog> confirmation; restores focus to the opener on close. */
export function ConfirmDialog({
  open,
  title,
  text,
  confirmLabel,
  cancelLabel,
  tone = 'default',
  pending,
  children,
  confirmDisabled,
  onConfirm,
  onCancel,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const titleId = useId()
  const textId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      openerRef.current = document.activeElement as HTMLElement | null
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
      openerRef.current?.focus()
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      className={`os-dialog${tone === 'danger' ? ' os-dialog--danger' : ''}`}
      aria-labelledby={titleId}
      aria-describedby={text ? textId : undefined}
      onCancel={(event) => {
        event.preventDefault()
        if (!pending) onCancel()
      }}
      onClick={(event) => {
        if (event.target === ref.current && !pending) onCancel()
      }}
    >
      <div className="os-dialog__body">
        <span className="os-dialog__icon" aria-hidden>
          <TriangleAlert size={20} strokeWidth={1.9} />
        </span>
        <h2 className="os-dialog__title" id={titleId}>
          {title}
        </h2>
        {text ? (
          <div className="os-dialog__text" id={textId}>
            {text}
          </div>
        ) : null}
        {children ? <div className="os-dialog__extra">{children}</div> : null}
      </div>
      <div className="os-dialog__actions">
        <Button variant="secondary" onClick={onCancel} disabled={pending} autoFocus>
          {cancelLabel}
        </Button>
        <Button
          variant={tone === 'danger' ? 'danger-solid' : 'primary'}
          onClick={onConfirm}
          loading={pending}
          disabled={confirmDisabled}
        >
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  )
}
