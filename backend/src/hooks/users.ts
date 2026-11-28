import type { CollectionAfterChangeHook, CollectionBeforeChangeHook, CollectionBeforeDeleteHook } from 'payload'

import { isOwner } from '@/auth/admin-roles'
import { recordSecurityAudit } from '@/services/audit-log'
import type { User } from '@/payload-types'

export const assignFirstUserAsOwner: CollectionBeforeChangeHook<User> = async ({
  data,
  operation,
  req,
}) => {
  if (operation !== 'create') return data

  const { totalDocs } = await req.payload.count({ collection: 'users', req })
  if (totalDocs === 0) {
    return { ...data, role: 'owner' }
  }

  if (!data.role) {
    return { ...data, role: 'admin' }
  }

  return data
}

export const protectUserRoleChanges: CollectionBeforeChangeHook<User> = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (operation !== 'update' || !originalDoc) return data

  const roleChanging = data.role != null && data.role !== originalDoc.role
  if (roleChanging && !isOwner(req.user)) {
    throw new Error('Only an owner may change administrative roles.')
  }

  if (roleChanging && originalDoc.id === req.user?.id && data.role === 'owner') {
    throw new Error('Administrators cannot promote themselves to owner.')
  }

  return data
}

export const auditAdminChanges: CollectionAfterChangeHook<User> = async ({
  doc,
  operation,
  previousDoc,
  req,
}) => {
  if (operation === 'create') {
    await recordSecurityAudit(req.payload, 'admin_created', {
      actorType: 'admin',
      actorId: req.user?.id ?? 'bootstrap',
      subjectType: 'user',
      subjectId: doc.id,
      metadata: { role: doc.role },
    })
    return
  }

  if (operation === 'update' && previousDoc && previousDoc.role !== doc.role) {
    await recordSecurityAudit(req.payload, 'admin_role_changed', {
      actorType: 'admin',
      actorId: req.user?.id,
      subjectType: 'user',
      subjectId: doc.id,
      metadata: { from: previousDoc.role, to: doc.role },
    })
  }
}

export const protectLastOwner: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const target = await req.payload.findByID({
    collection: 'users',
    id,
    overrideAccess: true,
    req,
  })

  if (target.role !== 'owner') return

  const owners = await req.payload.count({
    collection: 'users',
    where: { role: { equals: 'owner' } },
    req,
    overrideAccess: true,
  })

  if (owners.totalDocs <= 1) {
    throw new Error('The last owner account cannot be deleted.')
  }
}