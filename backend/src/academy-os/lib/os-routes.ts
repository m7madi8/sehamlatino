export type CommerceTab = 'orders' | 'payments' | 'refunds'
export type StudentsTab = 'students' | 'access' | 'progress'
export type SettingsTab = 'general' | 'integrations'
export type AdminsTab = 'admins' | 'activity'
export type ServiceKind = 'life_coaching' | 'in_person' | 'private_couple' | 'online'

export const COMMERCE_TABS = ['orders', 'payments', 'refunds'] as const
export const STUDENTS_TABS = ['students', 'access', 'progress'] as const
export const SETTINGS_TABS = ['general', 'integrations'] as const
export const ADMINS_TABS = ['admins', 'activity'] as const
export const SERVICE_KINDS = ['life_coaching', 'in_person', 'private_couple', 'online'] as const

export function parseTab<T extends string>(raw: string | undefined, allowed: readonly T[], fallback: T): T {
  return raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback
}

export function queryString(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    sp.set(key, String(value))
  }
  const encoded = sp.toString()
  return encoded ? `?${encoded}` : ''
}

export function ordersHref(tab: CommerceTab = 'orders', extra: Record<string, string | undefined> = {}): string {
  return `/os/orders${queryString({ tab: tab === 'orders' ? undefined : tab, ...extra })}`
}

export function studentsHref(tab: StudentsTab = 'students', extra: Record<string, string | undefined> = {}): string {
  return `/os/students${queryString({ tab: tab === 'students' ? undefined : tab, ...extra })}`
}

export function settingsHref(tab: SettingsTab = 'general'): string {
  return `/os/settings${queryString({ tab: tab === 'general' ? undefined : tab })}`
}

export function adminsHref(tab: AdminsTab = 'admins', extra: Record<string, string | undefined> = {}): string {
  return `/os/admins${queryString({ tab: tab === 'admins' ? undefined : tab, ...extra })}`
}

export function servicesHref(extra: Record<string, string | undefined> = {}): string {
  return `/os/services${queryString(extra)}`
}

export function redirectQuery(
  incoming: Record<string, string | undefined>,
  extras: Record<string, string | undefined> = {},
): Record<string, string | undefined> {
  return { ...incoming, ...extras }
}
