import type { OsLocale } from '@/academy-os/i18n/messages'
import { t } from '@/academy-os/i18n/messages'

export type NavItem = { href: string; labelKey: Parameters<typeof t>[1] }

export type NavSection = { sectionKey: Parameters<typeof t>[1]; items: NavItem[] }

export function academyNav(_locale: OsLocale): NavSection[] {
  return [
    {
      sectionKey: 'sectionOverview',
      items: [{ href: '/os', labelKey: 'navOverview' }],
    },
    {
      sectionKey: 'sectionAcademy',
      items: [
        { href: '/os/courses', labelKey: 'navCourses' },
        { href: '/os/lessons', labelKey: 'navLessons' },
        { href: '/os/enrollments', labelKey: 'navEnrollments' },
      ],
    },
    {
      sectionKey: 'sectionPeople',
      items: [{ href: '/os/students', labelKey: 'navStudents' }],
    },
    {
      sectionKey: 'sectionCommerce',
      items: [
        { href: '/os/orders', labelKey: 'navOrders' },
        { href: '/os/payments', labelKey: 'navPayments' },
        { href: '/os/refunds', labelKey: 'navRefunds' },
      ],
    },
    {
      sectionKey: 'sectionInsights',
      items: [{ href: '/os/reports', labelKey: 'navReports' }],
    },
    {
      sectionKey: 'sectionSystem',
      items: [
        { href: '/os/integrations', labelKey: 'navIntegrations' },
        { href: '/os/settings', labelKey: 'navSettings' },
        { href: '/os/admins', labelKey: 'navAdmins' },
        { href: '/os/activity', labelKey: 'navActivity' },
      ],
    },
  ]
}