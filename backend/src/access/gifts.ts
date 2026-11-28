import type { Access, Where } from 'payload'

import { isPrivilegedStaff, studentMatchesRequest } from '@/auth/access-helpers'

export const giftProductsReadPublic: Access = () => ({ status: { equals: 'published' } })

export const giftProductsReadStaff: Access = ({ req }) =>
  isPrivilegedStaff(req) ? true : giftProductsReadPublic({ req })

export const giftProductsWriteStaff: Access = ({ req }) => isPrivilegedStaff(req)

export const giftVouchersCreateStaff: Access = ({ req }) => isPrivilegedStaff(req)
export const giftVouchersUpdateStaff: Access = ({ req }) => isPrivilegedStaff(req)
export const giftVouchersDelete: Access = () => false

export const giftVouchersRead: Access = ({ req }) => {
  if (isPrivilegedStaff(req)) return true
  if (studentMatchesRequest(req) && req.user?.id) {
    const sid = req.user.id
    const scoped: Where = {
      or: [{ purchaser: { equals: sid } }, { redeemedBy: { equals: sid } }],
    }
    return scoped
  }
  return false
}

export const notificationOutboxStaff: Access = ({ req }) => isPrivilegedStaff(req)