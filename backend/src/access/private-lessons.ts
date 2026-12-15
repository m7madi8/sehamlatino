import type { Access } from 'payload'

import { isPrivilegedStaff } from '@/auth/access-helpers'

/** Catalog + requests — staff only via Payload; public uses academy API. */
export const privateLessonsStaffOnly: Access = ({ req }) => isPrivilegedStaff(req)

export const privateLessonsNoPublicCreate: Access = () => false
export const privateLessonsNoPublicRead: Access = () => false
export const privateLessonsNoDelete: Access = ({ req }) => isPrivilegedStaff(req)