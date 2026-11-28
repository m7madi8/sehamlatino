import type { Access } from 'payload'

import { isPrivilegedStaff } from '@/auth/access-helpers'

export const auditRead: Access = ({ req }) => isPrivilegedStaff(req)
export const auditCreate: Access = () => true
export const auditUpdate: Access = () => false
export const auditDelete: Access = () => false