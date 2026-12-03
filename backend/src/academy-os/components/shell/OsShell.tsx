'use client'

import {
  ChevronRight,
  ExternalLink,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  X,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'

import { academyNav, isNavItemActive, resolveBreadcrumbs } from '@/academy-os/config/navigation'
import { AccountMenu } from '@/academy-os/components/shell/AccountMenu'
import { LocaleSwitch } from '@/academy-os/components/shell/LocaleSwitch'
import { dir, t, type OsLocale } from '@/academy-os/i18n/messages'

export const RAIL_COOKIE = 'aos-rail'

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'

type Props = {
  locale: OsLocale
  displayName: string
  email: string
  initialCollapsed: boolean
  children: React.ReactNode
}

export function OsShell({ locale, displayName, email, initialCollapsed, children }: Props) {
  const pathname = usePathname() ?? '/os'
  const sections = academyNav()
  const crumbs = resolveBreadcrumbs(pathname, locale)
  const isRtl = dir(locale) === 'rtl'

  const [collapsed, setCollapsed] = useState(initialCollapsed)
  const [railMotion, setRailMotion] = useState(false)
  const [drawer, setDrawer] = useState<{ open: boolean; path: string }>({ open: false, path: pathname })
  const drawerOpen = drawer.open && drawer.path === pathname

  const railRef = useRef<HTMLElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  const toggleCollapse = useCallback(() => {
    setRailMotion(true)
    setCollapsed((prev) => {
      const next = !prev
      document.cookie = `${RAIL_COOKIE}=${next ? '1' : '0'}; path=/os; max-age=31536000; samesite=lax`
      return next
    })
  }, [])

  const closeDrawer = useCallback(() => {
    setDrawer({ open: false, path: pathname })
    menuButtonRef.current?.focus()
  }, [pathname])

  useEffect(() => {
    if (!drawerOpen) return
    const rail = railRef.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    rail?.querySelector<HTMLElement>(FOCUSABLE)?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeDrawer()
        return
      }
      if (event.key !== 'Tab' || !rail) return
      const focusable = Array.from(rail.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (!focusable.length) return
      const first = focusable[0]!
      const last = focusable[focusable.length - 1]!
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [drawerOpen, closeDrawer])

  const currentLabel = crumbs[crumbs.length - 1]?.label
  useEffect(() => {
    if (currentLabel) document.title = `${currentLabel} — SEHAM Academy OS`
  }, [currentLabel])

  const CollapseIcon = isRtl
    ? collapsed
      ? PanelRightOpen
      : PanelRightClose
    : collapsed
      ? PanelLeftOpen
      : PanelLeftClose

  return (
    <>
      <a href="#os-main" className="os-skip-link">
        {t(locale, 'skipToContent')}
      </a>
      <div
        className={`os-rail-backdrop${drawerOpen ? ' is-visible' : ''}`}
        onClick={closeDrawer}
        aria-hidden="true"
      />
      <div className={`os-app${collapsed ? ' is-rail-collapsed' : ''}${railMotion ? ' has-rail-motion' : ''}`}>
        <aside
          ref={railRef}
          id="os-rail"
          className={`os-rail${drawerOpen ? ' is-drawer-open' : ''}`}
          aria-label={t(locale, 'mainNavLabel')}
        >
          <div className="os-rail__head">
            <Link href="/os" className="os-rail__brand" aria-label={`SEHAM Academy OS — ${t(locale, 'navOverview')}`}>
              <Image src="/brand/seham-logo-ink.png" alt="" width={58} height={36} priority />
              <span className="os-rail__brand-text">
                <strong>Academy OS</strong>
                <span>{t(locale, 'productNameAr')}</span>
              </span>
            </Link>
            <button
              type="button"
              className="os-icon-btn os-rail__close"
              onClick={closeDrawer}
              aria-label={t(locale, 'closeMenu')}
            >
              <X size={18} aria-hidden />
            </button>
          </div>

          <nav className="os-rail__scroll" aria-label={t(locale, 'mainNavLabel')}>
            {sections.map((section) => (
              <div key={section.sectionKey} className="os-rail__group">
                <p className="os-rail__section-label" id={`os-nav-${section.sectionKey}`}>
                  {t(locale, section.sectionKey)}
                </p>
                <ul className="os-rail__list" aria-labelledby={`os-nav-${section.sectionKey}`}>
                  {section.items.map((item) => {
                    const active = isNavItemActive(item, pathname)
                    const Icon = item.icon
                    const label = t(locale, item.labelKey)
                    const className = `os-nav-item${active ? ' is-active' : ''}`
                    const content = (
                      <>
                        <Icon size={18} strokeWidth={1.75} aria-hidden />
                        <span className="os-nav-item__label">{label}</span>
                        {item.external ? <ExternalLink className="os-nav-item__ext" size={14} aria-hidden /> : null}
                      </>
                    )
                    return (
                      <li key={item.href}>
                        {item.external ? (
                          <a
                            href={item.href}
                            className={className}
                            title={collapsed ? label : undefined}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {content}
                            <span className="os-visually-hidden">{t(locale, 'opensInNewTab')}</span>
                          </a>
                        ) : (
                          <Link
                            href={item.href}
                            className={className}
                            aria-current={active ? 'page' : undefined}
                            title={collapsed ? label : undefined}
                            onClick={() => setDrawer({ open: false, path: pathname })}
                          >
                            {content}
                          </Link>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </nav>

          <div className="os-rail__footer">
            <span className="os-rail__version">Academy OS 2.0</span>
            <button
              type="button"
              className="os-icon-btn os-rail__collapse"
              onClick={toggleCollapse}
              aria-pressed={collapsed}
              aria-label={t(locale, collapsed ? 'expandSidebar' : 'collapseSidebar')}
              title={t(locale, collapsed ? 'expandSidebar' : 'collapseSidebar')}
            >
              <CollapseIcon size={18} aria-hidden />
            </button>
          </div>
        </aside>

        <div className="os-stage">
          <header className="os-topbar">
            <button
              ref={menuButtonRef}
              type="button"
              className="os-icon-btn os-icon-btn--bordered os-topbar__menu"
              onClick={() => setDrawer({ open: true, path: pathname })}
              aria-expanded={drawerOpen}
              aria-controls="os-rail"
              aria-label={t(locale, 'openMenu')}
            >
              <Menu size={18} aria-hidden />
            </button>
            <nav className="os-breadcrumb" aria-label={t(locale, 'breadcrumbLabel')}>
              <ol>
                {crumbs.map((crumb, idx) => {
                  const last = idx === crumbs.length - 1
                  return (
                    <Fragment key={`${crumb.label}-${idx}`}>
                      <li>
                        {crumb.href && !last ? (
                          <Link href={crumb.href}>{crumb.label}</Link>
                        ) : (
                          <span aria-current={last ? 'page' : undefined}>{crumb.label}</span>
                        )}
                      </li>
                      {!last ? (
                        <li aria-hidden="true" className="os-breadcrumb__sep">
                          <ChevronRight size={14} />
                        </li>
                      ) : null}
                    </Fragment>
                  )
                })}
              </ol>
            </nav>
            <div className="os-topbar__actions">
              <LocaleSwitch locale={locale} />
              <AccountMenu locale={locale} displayName={displayName} email={email} />
            </div>
          </header>
          <main className="os-workspace" id="os-main" tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>
    </>
  )
}
