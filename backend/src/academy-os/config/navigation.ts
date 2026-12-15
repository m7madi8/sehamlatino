import type { LucideIcon } from 'lucide-react'
import {
  BookOpenCheck,
  ChartColumn,
  CreditCard,
  Database,
  Gift,
  GraduationCap,
  MessageCircle,
  History,
  KeyRound,
  LayoutDashboard,
  MailCheck,
  MonitorPlay,
  Plug,
  ReceiptText,
  Settings,
  ShieldCheck,
  Undo2,
  Users,
} from 'lucide-react'

import { t, type MessageKey, type OsLocale } from '@/academy-os/i18n/messages'

export type NavItem = {
  href: string
  labelKey: MessageKey
  icon: LucideIcon
  external?: boolean
}

export type NavSection = { sectionKey: MessageKey; items: NavItem[] }

export type Crumb = { label: string; href?: string }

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
      { href: '/os/students', labelKey: 'navStudents', icon: Users },
      { href: '/os/enrollments', labelKey: 'navAccess', icon: KeyRound },
      { href: '/os/learning-progress', labelKey: 'navLearningProgress', icon: BookOpenCheck },
    ],
  },
  {
    sectionKey: 'sectionCommerce',
    items: [
      { href: '/os/orders', labelKey: 'navOrders', icon: ReceiptText },
      { href: '/os/payments', labelKey: 'navPayments', icon: CreditCard },
      { href: '/os/refunds', labelKey: 'navRefunds', icon: Undo2 },
      { href: '/os/gifts', labelKey: 'navGifts', icon: Gift },
      { href: '/os/private-lessons', labelKey: 'navPrivateLessons', icon: MessageCircle },
    ],
  },
  {
    sectionKey: 'sectionInsights',
    items: [{ href: '/os/reports', labelKey: 'navReports', icon: ChartColumn }],
  },
  {
    sectionKey: 'sectionSystem',
    items: [
      { href: '/os/notifications', labelKey: 'navNotifications', icon: MailCheck },
      { href: '/os/integrations', labelKey: 'navIntegrations', icon: Plug },
      { href: '/os/settings', labelKey: 'navSettings', icon: Settings },
      { href: '/os/admins', labelKey: 'navAdmins', icon: ShieldCheck },
      { href: '/os/activity', labelKey: 'navActivity', icon: History },
      { href: '/admin', labelKey: 'navPayloadAdvanced', icon: Database, external: true },
    ],
  },
]

export function academyNav(): NavSection[] {
  return NAV
}

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (item.external) return false
  if (item.href === '/os') return pathname === '/os'
  return pathname === item.href || pathname.startsWith(`${item.href}/`)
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
