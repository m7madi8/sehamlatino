'use client'

import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useState } from 'react'

import { academyNav, resolvePageTitle } from '@/academy-os/config/navigation'
import { AccountMenu } from '@/academy-os/components/shell/AccountMenu'
import { dir, t, type OsLocale } from '@/academy-os/i18n/messages'

const COLLAPSE_KEY = 'aos-rail-collapsed'

function readRailCollapsed(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === '1'
  } catch {
    return false
  }
}

type Props = {
  locale: OsLocale
  displayName: string
  email: string
  children: React.ReactNode
}

export function OsShell({ locale, displayName, email, children }: Props) {
  const pathname = usePathname() ?? '/os'
  const textDir = dir(locale)
  const sections = academyNav(locale)
  const [collapsed, setCollapsed] = useState(readRailCollapsed)
  const [drawerSession, setDrawerSession] = useState<{ open: boolean; path: string }>({
    open: false,
    path: pathname,
  })
  const drawerOpen = drawerSession.open && drawerSession.path === pathname

  const toggleCollapse = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0')
      } catch {
        /* ignore */
      }
      return next
    })
  }, [])

  return (
    <>
      <div
        className={`os-rail-backdrop${drawerOpen ? ' is-visible' : ''}`}
        onClick={() => setDrawerSession({ open: false, path: pathname })}
        aria-hidden={!drawerOpen}
      />
      <div className={`os-app${collapsed ? ' is-rail-collapsed' : ''}`}>
        <aside
          className={`os-rail${drawerOpen ? ' is-drawer-open' : ''}`}
          id="os-rail"
          dir={textDir}
        >
          <Link href="/os" className="os-rail__brand" prefetch>
            <Image
              src="/brand/seham-logo-ink.png"
              alt="Seham Latino Academy"
              width={52}
              height={52}
              style={{ height: 'auto', width: 52 }}
            />
            <span className="os-rail__brand-text">
              <strong>SEHAM Academy OS</strong>
              <span>{t(locale, 'productNameAr')}</span>
            </span>
          </Link>

          <div className="os-rail__scroll">
            <nav className="os-rail__nav" aria-label={t(locale, 'loginProduct')}>
              {sections.map((section) => (
                <div key={section.sectionKey}>
                  <p className="os-rail__section-label">{t(locale, section.sectionKey)}</p>
                  {section.items.map((item) => {
                    const active = item.href === '/os' ? pathname === '/os' : pathname.startsWith(item.href)
                    const Icon = item.icon
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`os-nav-item${active ? ' is-active' : ''}`}
                        prefetch
                        title={t(locale, item.labelKey)}
                      >
                        <Icon size={18} strokeWidth={1.75} aria-hidden />
                        <span>{t(locale, item.labelKey)}</span>
                      </Link>
                    )
                  })}
                </div>
              ))}
            </nav>
          </div>

          <div className="os-rail__footer">
            <AccountMenu locale={locale} displayName={displayName} email={email} />
            <button
              type="button"
              className="os-rail__collapse"
              onClick={toggleCollapse}
              aria-pressed={collapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
          </div>
        </aside>

        <div className="os-stage">
          <header className="os-toolbar" aria-label={t(locale, 'loginProduct')}>
            <button
              type="button"
              className="os-toolbar__menu"
              onClick={() => setDrawerSession({ open: true, path: pathname })}
              aria-expanded={drawerOpen}
              aria-controls="os-rail"
            >
              ≡
            </button>
            <div className="os-toolbar__head">
              <span className="os-toolbar__kicker">{t(locale, 'loginProduct')}</span>
              {pathname === '/os' ? (
                <p className="os-toolbar__title os-toolbar__title--home">{t(locale, 'navOverview')}</p>
              ) : (
                <h1 className="os-toolbar__title">{resolvePageTitle(pathname, locale)}</h1>
              )}
            </div>
          </header>
          <main className="os-workspace">{children}</main>
        </div>
      </div>
    </>
  )
}