import type { Access } from 'payload'

import { isPrivilegedStaff, studentMatchesRequest } from '@/auth/access-helpers'

export const commerceCreateDenied: Access = () => false
export const commerceDeleteDenied: Access = () => false

export const ordersRead: Access = ({ req }) => {
  if (isPrivilegedStaff(req)) return true
  if (studentMatchesRequest(req)) {
    return { student: { equals: req.user?.id } }
  }
  return false
}

export const ordersUpdateStaffOnly: Access = ({ req }) => isPrivilegedStaff(req)

export const paymentsRead: Access = ({ req }) => isPrivilegedStaff(req)

export const refundsRead: Access = ({ req }) => isPrivilegedStaff(req)

export const commerceInvoicesRead: Access = ({ req }) => isPrivilegedStaff(req)

export const idempotencyRead: Access = ({ req }) => isPrivilegedStaff(req)