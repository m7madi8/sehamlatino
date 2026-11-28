import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  BookOpen,
  ClipboardList,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  RotateCcw,
  Settings,
  ShoppingBag,
  UserCog,
  Users,
  Video,
} from 'lucide-react'

import type { OsLocale } from '@/academy-os/i18n/messages'
import { t } from '@/academy-os/i18n/messages'

export type NavItem = {
  href: string
  labelKey: Parameters<typeof t>[1]
  icon: LucideIcon
}

export type NavSection = { sectionKey: Parameters<typeof t>[1]; items: NavItem[] }

export function academyNav(_locale: OsLocale): NavSection[] {
  return [
    {
      sectionKey: 'sectionHome',
      items: [{ href: '/os', labelKey: 'navOverview', icon: LayoutDashboard }],
    },
    {
      sectionKey: 'sectionAcademy',
      items: [
        { href: '/os/students', labelKey: 'navStudents', icon: Users },
        { href: '/os/courses', labelKey: 'navCourses', icon: GraduationCap },
        { href: '/os/lessons', labelKey: 'navLessons', icon: Video },
        { href: '/os/enrollments', labelKey: 'navEnrollments', icon: ClipboardList },
        { href: '/os/learning-progress', labelKey: 'navLearningProgress', icon: BookOpen },
        { href: '/os/gifts', labelKey: 'navGifts', icon: BookOpen },
      ],
    },
    {
      sectionKey: 'sectionFinance',
      items: [
        { href: '/os/orders', labelKey: 'navOrders', icon: ShoppingBag },
        { href: '/os/payments', labelKey: 'navPayments', icon: CreditCard },
        { href: '/os/refunds', labelKey: 'navRefunds', icon: RotateCcw },
        { href: '/os/reports', labelKey: 'navReports', icon: BookOpen },
      ],
    },
    {
      sectionKey: 'sectionAdministration',
      items: [
        { href: '/os/settings', labelKey: 'navSettings', icon: Settings },
        { href: '/os/admins', labelKey: 'navAdmins', icon: UserCog },
        { href: '/os/activity', labelKey: 'navActivity', icon: Activity },
      ],
    },
  ]
}

export function resolvePageTitle(pathname: string, locale: OsLocale): string {
  const flat = academyNav(locale).flatMap((s) => s.items)
  const exact = flat.find((i) => (i.href === '/os' ? pathname === '/os' : pathname.startsWith(i.href)))
  if (exact) return t(locale, exact.labelKey)
  if (pathname.startsWith('/os/courses/new')) return t(locale, 'navCourses')
  if (pathname.includes('/edit')) return t(locale, 'navLessons')
  return t(locale, 'navOverview')
}