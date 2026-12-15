import { createHash } from 'node:crypto'

import { isPlaceholderName } from '@/lib/google-profile'
import type { Student } from '@/payload-types'

export function emailAvatarFallback(email: string): string | null {
  const normalized = String(email || '').trim().toLowerCase()
  if (!normalized.includes('@')) return null
  const hash = createHash('sha256').update(normalized).digest('hex')
  return `https://www.gravatar.com/avatar/${hash}?s=256&d=404`
}

export type StudentPublic = {
  id: number
  firstName: string
  lastName: string
  displayFirstName: string
  needsProfileName: boolean
  googleLinked: boolean
  email: string
  phone?: string | null
  preferredLanguage?: Student['preferredLanguage']
  accountStatus: Student['accountStatus']
  emailVerified?: boolean | null
  lastLoginAt?: string | null
  avatarUrl?: string | null
  createdAt: string
  updatedAt: string
}

function storedName(value: string | null | undefined): string {
  const trimmed = String(value || '').trim()
  if (!trimmed || isPlaceholderName(trimmed)) return ''
  return trimmed
}

export function toStudentPublic(doc: Student): StudentPublic {
  const firstName = storedName(doc.firstName)
  const lastName = storedName(doc.lastName)
  const displayFirstName = firstName
  return {
    id: doc.id,
    firstName,
    lastName,
    displayFirstName,
    needsProfileName: !firstName,
    googleLinked: Boolean(doc.googleSubject),
    email: doc.email,
    phone: doc.phone,
    preferredLanguage: doc.preferredLanguage,
    accountStatus: doc.accountStatus,
    emailVerified: Boolean((doc as Student & { _verified?: boolean | null })._verified),
    lastLoginAt: doc.lastLoginAt ?? null,
    avatarUrl: doc.avatarUrl || (doc.googleSubject ? null : emailAvatarFallback(doc.email)),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}
