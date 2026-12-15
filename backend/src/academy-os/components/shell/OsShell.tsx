'use client'

import { ExternalLink, Menu, X } from 'lucide-react'
import Image from 'next/image'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import {
  academyNav,
  isNavItemActive,
  navItemBadgeCount,
  resolveActiveSection,
  resolveBreadcrumbs,
  sectionBadgeCount,
  sectionEntryHref,
} from '@/academy-os/config/navigation'
import { AccountMenu } from '@/academy-os/components/shell/AccountMenu'
import { LocaleSwitch } from '@/academy-os/components/shell/LocaleSwitch'
import { OsNavLink, OsNavProvider, useOsNav } from '@/academy-os/components/shell/OsNav'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

export const RAIL_COOKIE = 'aos-rail'

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'

type Props = {
  locale: OsLocale
  displayName: string
  email: string
  badgesSlot?: ReactNode
  children: ReactNode
}

function formatBadge(count: number): string {
  return count > 99 ? '99+' : String(count)
}

function scrollActiveIntoView() {
  for (const selector of ['.os-chrome-pill.is-active', '.os-subnav__item.is-active']) {
    const el = document.querySelector(selector)
    const parent = el?.parentElement
    if (!el || !parent) continue
    const er = el.getBoundingClientRect()
    const pr = parent.getBoundingClientRect()
    if (er.left < pr.left - 4 || er.right > pr.right + 4) {
      el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'auto' })
    }
  }
}

export function OsShell({ locale, displayName, email, badgesSlot, children }: Props) {
  return (
    <OsNavProvider>
      {badgesSlot}
      <OsShellChrome locale={locale} displayName={displayName} email={email}>
        {children}
      </OsShellChrome>
    </OsNavProvider>
  )
}

function OsShellChrome({
  locale,
  displayName,
  email,
  children,
}: {
  locale: OsLocale
  displayName: string
  email: string
  children: ReactNode
}) {
  const { navPath, pathname, navigating, badges } = useOsNav()
  const sections = academyNav()
  const crumbs = resolveBreadcrumbs(navPath, locale)
  const activeSection = resolveActiveSection(navPath)
  const showSubnav = Boolean(activeSection && activeSection.items.length > 1)

  const [drawer, setDrawer] = useState<{ open: boolean; path: string }>({ open: false, path: pathname })
  const drawerOpen = drawer.open && drawer.path === pathname

  const railRef = useRef<HTMLElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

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

  useEffect(() => {
    scrollActiveIntoView()
  }, [navPath])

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
      <div className={`os-app${showSubnav ? ' has-subnav' : ''}${navigating ? ' is-navigating' : ''}`}>
        <aside
          ref={railRef}
          id="os-rail"
          className={`os-rail${drawerOpen ? ' is-drawer-open' : ''}`}
          aria-label={t(locale, 'mainNavLabel')}
        >
          <div className="os-rail__handle" aria-hidden="true" />
          <div className="os-rail__head">
            <OsNavLink href="/os" className="os-rail__brand" aria-label={`SEHAM Academy OS — ${t(locale, 'navOverview')}`}>
              <Image src="/brand/seham-logo-ink.png" alt="" width={72} height={44} priority />
              <span className="os-rail__brand-text">
                <strong>{t(locale, 'product')}</strong>
                <span>Seham Latino</span>
              </span>
            </OsNavLink>
            <button
              type="button"
              className="os-icon-btn os-rail__close"
              onClick={closeDrawer}
              aria-label={t(locale, 'closeMenu')}
            >
              <X size={22} aria-hidden />
            </button>
          </div>

          <nav className="os-rail__scroll" aria-label={t(locale, 'mainNavLabel')}>
            {sections.map((section) => (
              <div key={section.sectionKey} className="os-rail__group">
                {section.sectionKey === 'sectionHome' ? null : (
                  <p className="os-rail__section-label" id={`os-nav-${section.sectionKey}`}>
                    {t(locale, section.sectionKey)}
                  </p>
                )}
                <ul
                  className="os-rail__list"
                  aria-labelledby={section.sectionKey === 'sectionHome' ? undefined : `os-nav-${section.sectionKey}`}
                >
                  {section.items.map((item) => {
                    const active = isNavItemActive(item, navPath)
                    const Icon = item.icon
                    const label = t(locale, item.labelKey)
                    const count = navItemBadgeCount(item, badges)
                    const className = `os-nav-item${active ? ' is-active' : ''}`
                    const content = (
                      <>
                        <Icon size={22} strokeWidth={1.7} aria-hidden />
                        <span className="os-nav-item__label">{label}</span>
                        {count > 0 ? (
                          <span className="os-nav-item__badge" aria-label={String(count)}>
                            {formatBadge(count)}
                          </span>
                        ) : null}
                        {item.external ? <ExternalLink className="os-nav-item__ext" size={14} aria-hidden /> : null}
                      </>
                    )
                    return (
                      <li key={item.href}>
                        {item.external ? (
                          <a
                            href={item.href}
                            className={className}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {content}
                            <span className="os-visually-hidden">{t(locale, 'opensInNewTab')}</span>
                          </a>
                        ) : (
                          <OsNavLink
                            href={item.href}
                            className={className}
                            aria-current={active ? 'page' : undefined}
                            onNavigate={() => setDrawer({ open: false, path: pathname })}
                          >
                            {content}
                          </OsNavLink>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        <div className="os-stage">
          <header className="os-chrome">
            {navigating ? (
              <div className="os-nav-progress" role="progressbar" aria-hidden="true">
                <span className="os-nav-progress__bar" />
              </div>
            ) : null}
            <div className="os-topbar">
              <button
                ref={menuButtonRef}
                type="button"
                className="os-icon-btn os-icon-btn--bordered os-topbar__menu"
                onClick={() => setDrawer({ open: true, path: pathname })}
                aria-expanded={drawerOpen}
                aria-controls="os-rail"
                aria-label={t(locale, 'openMenu')}
              >
                <Menu size={22} aria-hidden />
              </button>

              <OsNavLink href="/os" className="os-brand" aria-label={`SEHAM Academy OS — ${t(locale, 'navOverview')}`}>
                <Image src="/brand/seham-logo-ink.png" alt="" width={70} height={42} priority />
                <span className="os-brand__text">{t(locale, 'product')}</span>
              </OsNavLink>

              <div className="os-topbar__actions">
                <LocaleSwitch locale={locale} />
                <AccountMenu locale={locale} displayName={displayName} email={email} />
              </div>
            </div>

            <nav className="os-chrome-nav" aria-label={t(locale, 'mainNavLabel')}>
              <div className="os-chrome-pills">
                {sections.map((section) => {
                  const active = activeSection?.sectionKey === section.sectionKey
                  const count = sectionBadgeCount(section, badges)
                  const label = t(locale, section.sectionKey)
                  return (
                    <OsNavLink
                      key={section.sectionKey}
                      href={sectionEntryHref(section)}
                      className={`os-chrome-pill${active ? ' is-active' : ''}`}
                      aria-current={active ? 'page' : undefined}
                    >
                      {label}
                      {count > 0 ? (
                        <span className="os-chrome-pill__badge" aria-label={String(count)}>
                          {formatBadge(count)}
                        </span>
                      ) : null}
                    </OsNavLink>
                  )
                })}
              </div>
            </nav>

            {showSubnav && activeSection ? (
              <nav className="os-subnav" aria-label={t(locale, activeSection.sectionKey)}>
                {activeSection.items.map((item) => {
                  const active = isNavItemActive(item, navPath)
                  const count = navItemBadgeCount(item, badges)
                  const label = t(locale, item.labelKey)
                  const className = `os-subnav__item${active ? ' is-active' : ''}`
                  if (item.external) {
                    return (
                      <a
                        key={item.href}
                        href={item.href}
                        className={className}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {label}
                        <ExternalLink size={12} aria-hidden />
                        <span className="os-visually-hidden">{t(locale, 'opensInNewTab')}</span>
                      </a>
                    )
                  }
                  return (
                    <OsNavLink
                      key={item.href}
                      href={item.href}
                      className={className}
                      aria-current={active ? 'page' : undefined}
                    >
                      {label}
                      {count > 0 ? (
                        <span className="os-subnav__badge" aria-label={String(count)}>
                          {formatBadge(count)}
                        </span>
                      ) : null}
                    </OsNavLink>
                  )
                })}
              </nav>
            ) : null}
          </header>

          <main className="os-workspace" id="os-main" tabIndex={-1} aria-busy={navigating}>
            {children}
          </main>
        </div>
      </div>
    </>
  )
}
