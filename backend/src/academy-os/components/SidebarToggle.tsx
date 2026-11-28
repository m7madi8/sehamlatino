'use client'

import { useCallback } from 'react'

export function SidebarToggle({ label }: { label: string }) {
  const onToggle = useCallback(() => {
    const el = document.getElementById('aos-sidebar')
    if (!el) return
    el.classList.toggle('is-open')
  }, [])

  return (
    <button type="button" className="aos-btn aos-btn--ghost aos-btn--sm" onClick={onToggle} aria-controls="aos-sidebar">
      {label}
    </button>
  )
}