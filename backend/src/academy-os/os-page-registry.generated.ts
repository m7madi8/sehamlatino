/* eslint-disable */
import type { ComponentType } from 'react'

export type OsPageProps = {
  params: Promise<Record<string, string>>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export const osPageRegistry = [
  { pattern: [], load: () => import('./page-modules/_root') },
  { pattern: ["activity"], load: () => import('./page-modules/activity') },
  { pattern: ["admins"], load: () => import('./page-modules/admins') },
  { pattern: ["courses"], load: () => import('./page-modules/courses') },
  { pattern: ["courses",":id"], load: () => import('./page-modules/courses__id') },
  { pattern: ["courses",":id","edit"], load: () => import('./page-modules/courses__id__edit') },
  { pattern: ["courses","new"], load: () => import('./page-modules/courses__new') },
  { pattern: ["enrollments"], load: () => import('./page-modules/enrollments') },
  { pattern: ["gifts"], load: () => import('./page-modules/gifts') },
  { pattern: ["gifts","products"], load: () => import('./page-modules/gifts__products') },
  { pattern: ["gifts","products",":id","edit"], load: () => import('./page-modules/gifts__products__id__edit') },
  { pattern: ["gifts","vouchers",":id"], load: () => import('./page-modules/gifts__vouchers__id') },
  { pattern: ["integrations"], load: () => import('./page-modules/integrations') },
  { pattern: ["learning-progress"], load: () => import('./page-modules/learning-progress') },
  { pattern: ["lessons"], load: () => import('./page-modules/lessons') },
  { pattern: ["lessons",":id","edit"], load: () => import('./page-modules/lessons__id__edit') },
  { pattern: ["lessons","new"], load: () => import('./page-modules/lessons__new') },
  { pattern: ["notifications"], load: () => import('./page-modules/notifications') },
  { pattern: ["orders"], load: () => import('./page-modules/orders') },
  { pattern: ["orders",":id"], load: () => import('./page-modules/orders__id') },
  { pattern: ["payments"], load: () => import('./page-modules/payments') },
  { pattern: ["payments",":id"], load: () => import('./page-modules/payments__id') },
  { pattern: ["private-lessons"], load: () => import('./page-modules/private-lessons') },
  { pattern: ["private-lessons",":id"], load: () => import('./page-modules/private-lessons__id') },
  { pattern: ["promos"], load: () => import('./page-modules/promos') },
  { pattern: ["refunds"], load: () => import('./page-modules/refunds') },
  { pattern: ["refunds",":id"], load: () => import('./page-modules/refunds__id') },
  { pattern: ["registration-requests"], load: () => import('./page-modules/registration-requests') },
  { pattern: ["registration-requests",":id"], load: () => import('./page-modules/registration-requests__id') },
  { pattern: ["reports"], load: () => import('./page-modules/reports') },
  { pattern: ["service-offerings"], load: () => import('./page-modules/service-offerings') },
  { pattern: ["services"], load: () => import('./page-modules/services') },
  { pattern: ["settings"], load: () => import('./page-modules/settings') },
  { pattern: ["students"], load: () => import('./page-modules/students') },
  { pattern: ["students",":id"], load: () => import('./page-modules/students__id') },
  { pattern: ["login"], load: () => import('./page-modules/login') },
] as const
