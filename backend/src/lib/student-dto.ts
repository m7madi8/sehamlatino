import type { Student } from '@/payload-types'

export type StudentPublic = {
  id: number
  firstName: string
  lastName: string
  email: string
  phone?: string | null
  preferredLanguage?: Student['preferredLanguage']
  accountStatus: Student['accountStatus']
  emailVerified?: boolean | null
  lastLoginAt?: string | null
  createdAt: string
  updatedAt: string
}

export function toStudentPublic(doc: Student): StudentPublic {
  return {
    id: doc.id,
    firstName: doc.firstName,
    lastName: doc.lastName,
    email: doc.email,
    phone: doc.phone,
    preferredLanguage: doc.preferredLanguage,
    accountStatus: doc.accountStatus,
    emailVerified: Boolean((doc as Student & { _verified?: boolean | null })._verified),
    lastLoginAt: doc.lastLoginAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}