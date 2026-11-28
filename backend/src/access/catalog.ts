import type { Access } from 'payload'

import { isPrivilegedStaff } from '@/auth/access-helpers'

/** Catalog collections are not readable via anonymous Payload REST — use `/api/academy/v1/courses`. */
export const catalogStaffOnly: Access = ({ req }) => isPrivilegedStaff(req)

export const catalogCreate: Access = catalogStaffOnly
export const catalogRead: Access = catalogStaffOnly
export const catalogUpdate: Access = catalogStaffOnly
export const catalogDelete: Access = ({ req }) => isPrivilegedStaff(req)

export const academySettingsRead: Access = () => true
export const academySettingsUpdate: Access = catalogStaffOnly