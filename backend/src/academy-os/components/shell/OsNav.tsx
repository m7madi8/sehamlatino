'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { academyNav, type NavBadges } from '@/academy-os/config/navigation'

type OsNavContextValue = {
  pathname: string
  navPath: string
  navigating: boolean
  badges: NavBadges | undefined
  setPendingPath: (path: string | null) => void
  setBadges: (badges: NavBadges) => void
}

const OsNavContext = createContext<OsNavContextValue | null>(null)

export function useOsNav(): OsNavContextValue {
  const value = useContext(OsNavContext)
  if (!value) throw new Error('useOsNav must be used within OsNavProvider')
  return value
}

function pathFromHref(href: string): string {
  return href.split('?')[0] || href
}

export function OsNavProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '/os'
  const router = useRouter()
  const [pendingPath, setPendingPath] = useState<string | null>(null)
  const [badges, setBadges] = useState<NavBadges | undefined>(undefined)
  const [syncedPathname, setSyncedPathname] = useState(pathname)

  if (pathname !== syncedPathname) {
    setSyncedPathname(pathname)
    if (pendingPath !== null) {
      setPendingPath(null)
    }
  }

  const navigating = Boolean(pendingPath && pendingPath !== pathname)
  const navPath = navigating && pendingPath ? pendingPath : pathname

  useEffect(() => {
    const hrefs = academyNav()
      .flatMap((section) => section.items)
      .filter((item) => !item.external)
      .flatMap((item) => [item.href, ...(item.aliases ?? [])])

    let index = 0
    let timer = 0
    let cancelled = false

    const prefetchNext = () => {
      if (cancelled || index >= hrefs.length) return
      void router.prefetch(hrefs[index++]!)
      timer = window.setTimeout(prefetchNext, 40)
    }

    timer = window.setTimeout(prefetchNext, 50)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [router])

  const value = useMemo(
    () => ({ pathname, navPath, navigating, badges, setPendingPath, setBadges }),
    [pathname, navPath, navigating, badges],
  )

  return <OsNavContext.Provider value={value}>{children}</OsNavContext.Provider>
}

export function OsBadgeSync({ badges }: { badges: NavBadges }) {
  const { setBadges } = useOsNav()
  useEffect(() => {
    setBadges(badges)
  }, [badges, setBadges])
  return null
}

type OsNavLinkProps = {
  href: string
  className?: string
  children: ReactNode
  'aria-current'?: 'page'
  'aria-label'?: string
  onNavigate?: () => void
}

export function OsNavLink({ href, className, children, onNavigate, ...rest }: OsNavLinkProps) {
  const { setPendingPath } = useOsNav()
  const mark = useCallback(() => {
    setPendingPath(pathFromHref(href))
    onNavigate?.()
  }, [href, onNavigate, setPendingPath])

  return (
    <Link href={href} prefetch className={className} onNavigate={mark} {...rest}>
      {children}
    </Link>
  )
}
