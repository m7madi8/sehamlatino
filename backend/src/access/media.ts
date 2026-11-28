import type { Access } from 'payload'

/**
 * Public read for approved marketing and CMS assets only.
 * Paid lesson video belongs on Bunny Stream, not this collection (Phase 06+).
 */
export const mediaRead: Access = () => true

export const mediaCreate: Access = ({ req }) => Boolean(req.user)

export const mediaUpdate: Access = ({ req }) => Boolean(req.user)

export const mediaDelete: Access = ({ req }) => Boolean(req.user)