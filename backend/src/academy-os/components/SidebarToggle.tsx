'use client'

import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'aos-sidebar-collapsed'

function readCollapsedPref(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function SidebarToggle({ label }: { label: string }) {
  const [collapsed, setCollapsed] = useState(readCollapsedPref)

  const onToggle = useCallback(() => {
    const el = document.getElementById('aos-sidebar')
    const shell = el?.closest('.aos-shell')
    if (!el) return

    const mobile = window.matchMedia('(max-width: 900px)').matches
    if (mobile) {
      el.classList.toggle('is-open')
      return
    }

    const next = !shell?.classList.contains('aos-shell--collapsed')
    shell?.classList.toggle('aos-shell--collapsed', next)
    setCollapsed(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    const shell = document.querySelector('.aos-shell')
    if (collapsed) shell?.classList.add('aos-shell--collapsed')
  }, [collapsed])

  return (
    <button
      type="button"
      className="aos-btn aos-btn--ghost aos-btn--sm"
      onClick={onToggle}
      aria-controls="aos-sidebar"
      aria-expanded={!collapsed}
    >
      {label}
    </button>
  )
}