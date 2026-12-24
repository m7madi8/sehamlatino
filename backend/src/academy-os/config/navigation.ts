import type { LucideIcon } from 'lucide-react'
import {
  ChartColumn,
  Gift,
  GraduationCap,
  LayoutDashboard,
  MailCheck,
  MessageCircle,
  MonitorPlay,
  ReceiptText,
  Settings,
  ShieldCheck,
  TicketPercent,
  Users,
} from 'lucide-react'

import { t, type MessageKey, type OsLocale } from '@/academy-os/i18n/messages'

export type NavBadgeKey =
  | 'privateLessons'
  | 'registrationRequests'
  | 'notifications'
  | 'orders'
  | 'payments'

export type NavItem = {
  href: string
  labelKey: MessageKey
  icon: LucideIcon
  external?: boolean
  badgeKey?: NavBadgeKey
  badgeKeys?: NavBadgeKey[]
  aliases?: string[]
}

export type NavSection = { sectionKey: MessageKey; items: NavItem[] }

export type Crumb = { label: string; href?: string }

export type NavBadges = Partial<Record<NavBadgeKey, number>>

const NAV: NavSection[] = [
  {
    sectionKey: 'sectionHome',
    items: [{ href: '/os', labelKey: 'navOverview', icon: LayoutDashboard }],
  },
  {
    sectionKey: 'sectionAcademy',
    items: [
      { href: '/os/courses', labelKey: 'navCourses', icon: GraduationCap },
      { href: '/os/lessons', labelKey: 'navLessons', icon: MonitorPlay },
      {
        href: '/os/students',
        labelKey: 'navStudents',
        icon: Users,
        aliases: ['/os/enrollments', '/os/learning-progress'],
      },
    ],
  },
  {
    sectionKey: 'sectionServices',
    items: [
      {
        href: '/os/services',
        labelKey: 'navServices',
        icon: MessageCircle,
        badgeKey: 'privateLessons',
        aliases: ['/os/private-lessons'],
      },
      {
        href: '/os/registration-requests',
        labelKey: 'navRegistrationRequests',
        icon: MessageCircle,
        badgeKey: 'registrationRequests',
        aliases: [],
      },
      {
        href: '/os/service-offerings',
        labelKey: 'navServiceOfferings',
        icon: MessageCircle,
        aliases: [],
      },
    ],
  },
  {
    sectionKey: 'sectionCommerce',
    items: [
      {
        href: '/os/orders',
        labelKey: 'navOrdersPayments',
        icon: ReceiptText,
        badgeKeys: ['orders', 'payments'],
        aliases: ['/os/payments', '/os/refunds'],
      },
      { href: '/os/gifts', labelKey: 'navGifts', icon: Gift },
      { href: '/os/promos', labelKey: 'navPromos', icon: TicketPercent },
      { href: '/os/reports', labelKey: 'navReports', icon: ChartColumn },
    ],
  },
  {
    sectionKey: 'sectionSystem',
    items: [
      { href: '/os/notifications', labelKey: 'navNotifications', icon: MailCheck, badgeKey: 'notifications' },
      {
        href: '/os/settings',
        labelKey: 'navSettingsIntegrations',
        icon: Settings,
        aliases: ['/os/integrations'],
      },
      {
        href: '/os/admins',
        labelKey: 'navAdminsActivity',
        icon: ShieldCheck,
        aliases: ['/os/activity'],
      },
    ],
  },
]

export function academyNav(): NavSection[] {
  return NAV
}

export function navItemBadgeCount(item: NavItem, badges?: NavBadges): number {
  const keys = item.badgeKeys ?? (item.badgeKey ? [item.badgeKey] : [])
  return keys.reduce((sum, key) => sum + (badges?.[key] ?? 0), 0)
}

function pathMatches(href: string, pathname: string): boolean {
  if (href === '/os') return pathname === '/os'
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (item.external) return false
  if (pathMatches(item.href, pathname)) return true
  return Boolean(item.aliases?.some((alias) => pathMatches(alias, pathname)))
}

export function resolveActiveSection(pathname: string): NavSection | undefined {
  return NAV.find((section) => section.items.some((item) => isNavItemActive(item, pathname)))
}

export function sectionEntryHref(section: NavSection): string {
  return section.items[0]?.href ?? '/os'
}

export function sectionBadgeCount(section: NavSection, badges?: NavBadges): number {
  return section.items.reduce((sum, item) => sum + navItemBadgeCount(item, badges), 0)
}

/** Third-level crumbs for detail routes; the first match wins. */
const DETAIL_ROUTES: { pattern: RegExp; trail: (MessageKey | { key: MessageKey; href: string })[] }[] = [
  { pattern: /^\/os\/students\/[^/]+$/, trail: ['crumbStudentProfile'] },
  { pattern: /^\/os\/courses\/new$/, trail: ['crumbNewCourse'] },
  { pattern: /^\/os\/courses\/[^/]+(\/edit)?$/, trail: ['crumbEditCourse'] },
  { pattern: /^\/os\/lessons\/new$/, trail: ['crumbNewLesson'] },
  { pattern: /^\/os\/lessons\/[^/]+\/edit$/, trail: ['crumbEditLesson'] },
  { pattern: /^\/os\/orders\/[^/]+$/, trail: ['crumbOrderDetail'] },
  { pattern: /^\/os\/payments\/[^/]+$/, trail: ['crumbPaymentDetail'] },
  { pattern: /^\/os\/refunds\/[^/]+$/, trail: ['navRefunds'] },
  { pattern: /^\/os\/gifts\/products$/, trail: ['crumbGiftProducts'] },
  {
    pattern: /^\/os\/gifts\/products\/[^/]+\/edit$/,
    trail: [{ key: 'crumbGiftProducts', href: '/os/gifts/products' }, 'crumbEditGiftProduct'],
  },
  { pattern: /^\/os\/gifts\/vouchers\/[^/]+$/, trail: ['crumbVoucher'] },
  { pattern: /^\/os\/private-lessons\/[^/]+$/, trail: ['crumbPrivateLessonRequest'] },
]

export function resolveBreadcrumbs(pathname: string, locale: OsLocale): Crumb[] {
  for (const section of NAV) {
    const item = section.items.find((i) => isNavItemActive(i, pathname))
    if (!item) continue
    if (item.href === '/os') return [{ label: t(locale, 'navOverview') }]

    const detail = DETAIL_ROUTES.find((r) => r.pattern.test(pathname))
    const crumbs: Crumb[] = [{ label: t(locale, section.sectionKey) }]
    if (!detail || pathname === item.href) {
      crumbs.push({ label: t(locale, item.labelKey) })
      return crumbs
    }
    crumbs.push({ label: t(locale, item.labelKey), href: item.href })
    for (const step of detail.trail) {
      crumbs.push(typeof step === 'string' ? { label: t(locale, step) } : { label: t(locale, step.key), href: step.href })
    }
    return crumbs
  }
  return [{ label: t(locale, 'navOverview'), href: '/os' }]
}
