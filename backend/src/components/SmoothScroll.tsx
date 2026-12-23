'use client'

import { ReactLenis, useLenis } from 'lenis/react'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'

import 'lenis/dist/lenis.css'

type GsapLike = {
  registerPlugin: (...plugins: unknown[]) => void
  ticker: {
    lagSmoothing: (threshold: number, lagCap?: number) => void
    add: (fn: (time: number) => void) => void
    remove: (fn: (time: number) => void) => void
  }
}

type ScrollTriggerLike = { update: () => void; refresh?: () => void }

function readGsap(): { gsap: GsapLike; ScrollTrigger: ScrollTriggerLike } | null {
  const win = window as Window & {
    gsap?: GsapLike
    ScrollTrigger?: ScrollTriggerLike
  }
  if (!win.gsap || !win.ScrollTrigger) return null
  return { gsap: win.gsap, ScrollTrigger: win.ScrollTrigger }
}

function readHeaderAnchorOffset(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--header-h').trim()
  const h = parseFloat(raw)
  return Number.isFinite(h) && h > 0 ? -h : -88
}

function markLenisPreventTargets() {
  document.querySelectorAll('dialog, [role="dialog"]').forEach((el) => {
    el.setAttribute('data-lenis-prevent', '')
  })
  document.querySelectorAll('[data-acct-menu], .acct-menu, #seham-cookie-consent').forEach((el) => {
    el.setAttribute('data-lenis-prevent', '')
  })
  const menu = document.querySelector('#sl-menu')
  if (menu) {
    menu.setAttribute('data-lenis-prevent', '')
    const scroller = menu.querySelector('.sl-menu__inner')
    if (scroller) scroller.setAttribute('data-lenis-prevent', '')
  }
}

function LenisPublicRuntime() {
  const lenis = useLenis()
  const pathname = usePathname()
  const popNavigationRef = useRef(false)
  const pathnameInitRef = useRef(true)

  useEffect(() => {
    const onPopState = () => {
      popNavigationRef.current = true
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (!lenis) return
    if (pathnameInitRef.current) {
      pathnameInitRef.current = false
      return
    }
    if (popNavigationRef.current) {
      popNavigationRef.current = false
      const kit = readGsap()
      kit?.ScrollTrigger.refresh?.()
      kit?.ScrollTrigger.update()
      return
    }
    lenis.scrollTo(0, { immediate: true })
    const kit = readGsap()
    kit?.ScrollTrigger.refresh?.()
    kit?.ScrollTrigger.update()
  }, [pathname, lenis])

  useEffect(() => {
    if (!lenis) return
    if (window.__sehamLenis && window.__sehamLenis !== lenis) {
      window.__sehamLenis.destroy?.()
    }
    window.__sehamLenis = lenis
    window.__sehamReactLenis = true
    markLenisPreventTargets()

    const root = document.documentElement
    const syncLock = () => {
      if (root.classList.contains('is-scroll-locked')) lenis.stop()
      else if (lenis.isStopped) lenis.start()
    }
    const lockObserver = new MutationObserver(syncLock)
    lockObserver.observe(root, { attributes: true, attributeFilter: ['class'] })
    syncLock()

    const menu = document.querySelector('#sl-menu')
    if (menu) {
      const menuObserver = new MutationObserver(syncLock)
      menuObserver.observe(menu, { attributes: true, attributeFilter: ['open'] })
    }

    let gsapCleanup: (() => void) | undefined
    let pollId = 0
    let autoRafTimer = 0
    let gsapBound = false

    const releaseGsapDriver = () => {
      gsapCleanup?.()
      gsapCleanup = undefined
      gsapBound = false
      lenis.options.autoRaf = true
      if (!root.classList.contains('is-scroll-locked')) lenis.start()
    }

    const bindGsap = () => {
      if (gsapBound) return true
      const kit = readGsap()
      if (!kit) return false
      const { gsap, ScrollTrigger } = kit
      gsap.registerPlugin(ScrollTrigger)
      gsap.ticker.lagSmoothing(0)
      lenis.options.autoRaf = false
      const onTick = (time: number) => {
        lenis.raf(time * 1000)
      }
      const onScroll = () => ScrollTrigger.update()
      gsap.ticker.add(onTick)
      lenis.on('scroll', onScroll)
      if (!root.classList.contains('is-scroll-locked')) lenis.start()
      gsapBound = true
      gsapCleanup = () => {
        gsap.ticker.remove(onTick)
        lenis.off('scroll', onScroll)
      }
      return true
    }

    const scrollInitialHash = () => {
      const hash = window.location.hash.replace(/^#/, '')
      if (!hash) return
      const key = (() => {
        const loc = window.location.pathname.replace(/\/$/, '') || '/'
        if (loc === '/' || loc === '/index.html') return 'home'
        if (loc === '/en' || loc === '/en/index.html') return 'home'
        return null
      })()
      if (!key) return
      const target = document.getElementById(hash)
      if (!target) return
      lenis.scrollTo(target, { offset: readHeaderAnchorOffset(), immediate: false })
    }

    const onPreloadDone = () => {
      const kit = readGsap()
      kit?.ScrollTrigger.refresh?.()
      lenis.resize?.()
      scrollInitialHash()
    }
    document.addEventListener('seham:preload-done', onPreloadDone)
    const hashTimers = [
      window.setTimeout(scrollInitialHash, 150),
      window.setTimeout(scrollInitialHash, 900),
    ]

    if (!bindGsap()) {
      lenis.options.autoRaf = true
      if (!root.classList.contains('is-scroll-locked')) lenis.start()
      pollId = window.setInterval(() => {
        if (bindGsap()) {
          window.clearInterval(pollId)
          pollId = 0
        }
      }, 50)
      autoRafTimer = window.setTimeout(() => {
        if (pollId) {
          window.clearInterval(pollId)
          pollId = 0
        }
        if (!gsapBound) {
          lenis.options.autoRaf = true
          if (!root.classList.contains('is-scroll-locked')) lenis.start()
        }
      }, 8000)
    }

    const domObserver = new MutationObserver(markLenisPreventTargets)
    domObserver.observe(document.body, { childList: true, subtree: true })

    return () => {
      hashTimers.forEach((id) => window.clearTimeout(id))
      document.removeEventListener('seham:preload-done', onPreloadDone)
      lockObserver.disconnect()
      domObserver.disconnect()
      if (pollId) window.clearInterval(pollId)
      if (autoRafTimer) window.clearTimeout(autoRafTimer)
      releaseGsapDriver()
      if (window.__sehamLenis === lenis) delete window.__sehamLenis
      delete window.__sehamReactLenis
    }
  }, [lenis])

  return null
}

const LENIS_DESKTOP_MQ =
  '(min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'

export default function SmoothScroll() {
  const [enabled, setEnabled] = useState(false)
  const [anchorOffset, setAnchorOffset] = useState(-88)

  useEffect(() => {
    const mq = window.matchMedia(LENIS_DESKTOP_MQ)
    const update = () => setEnabled(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const read = () => setAnchorOffset(readHeaderAnchorOffset())
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [])

  const options = useMemo(
    () =>
      ({
        lerp: 0.1,
        smoothWheel: true,
        syncTouch: false,
        anchors: { offset: anchorOffset },
        autoRaf: true,
      }) as const,
    [anchorOffset],
  )

  if (!enabled) return null

  return (
    <ReactLenis root options={options}>
      <LenisPublicRuntime />
    </ReactLenis>
  )
}

declare global {
  interface Window {
    __sehamLenis?: import('lenis').default & { destroy?: () => void }
    __sehamReactLenis?: boolean
  }
}