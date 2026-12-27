'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

declare global {
  interface Window {
    __sehamSectionReveal?: boolean
    __sehamSectionRevealBoot?: () => void
    __sehamSectionRevealCleanup?: () => void
  }
}

/** Re-bind scroll fades after App Router navigations; script lives in injected head. */
export default function SectionReveal() {
  const pathname = usePathname()
  const firstPath = useRef(true)

  useEffect(() => {
    return () => {
      window.__sehamSectionRevealCleanup?.()
    }
  }, [])

  useEffect(() => {
    if (firstPath.current) {
      firstPath.current = false
      return
    }
    if (/\/contact\.html$/i.test(pathname)) {
      window.__sehamSectionRevealCleanup?.()
      document.documentElement.classList.remove(
        'js-seham-reveal-pending',
        'js-seham-reveal-ready',
      )
      document.documentElement.classList.add('js-seham-reveal-fallback')
      return
    }
    window.__sehamSectionRevealCleanup?.()
    delete window.__sehamSectionReveal
    document.documentElement.classList.add('js-seham-reveal-pending')
    document.documentElement.classList.remove('js-seham-reveal-ready', 'js-seham-reveal-fallback')
    window.__sehamSectionRevealBoot?.()
    const win = window as Window & { ScrollTrigger?: { refresh?: () => void } }
    const refreshSt = () => win.ScrollTrigger?.refresh?.()
    refreshSt()
    window.addEventListener('load', refreshSt, { once: true })
    document.fonts?.ready?.then(refreshSt).catch(() => {})
  }, [pathname])

  return null
}