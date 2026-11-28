import { requireAdminSession } from '@/academy-os/auth/session'
import { AdminInviteForm } from '@/academy-os/components/AdminInviteForm'
import { EmptyState } from '@/academy-os/components/EmptyState'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { formatDateTime } from '@/academy-os/lib/format'
import { isOwner } from '@/auth/admin-roles'
import { t } from '@/academy-os/i18n/messages'
import { USERS_COLLECTION } from '@/lib/constants'

export default async function AdminsPage() {
  const { payload, locale, user } = await requireAdminSession()
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'

  const result = await payload.find({
    collection: USERS_COLLECTION,
    where: {
      or: [{ role: { equals: 'owner' } }, { role: { equals: 'admin' } }],
    },
    limit: 50,
    sort: 'createdAt',
    depth: 0,
    overrideAccess: true,
  })

  return (
    <>
      <PageHeading title={t(locale, 'navAdmins')} />
      {isOwner(user) ? <AdminInviteForm locale={locale} /> : null}
      {result.docs.length === 0 ? (
        <EmptyState message={t(locale, 'empty')} />
      ) : (
        <div className="aos-table-wrap">
          <table className="aos-table">
            <thead>
              <tr>
                <th>{locale === 'ar' ? 'الاسم' : 'Name'}</th>
                <th>{t(locale, 'email')}</th>
                <th>{locale === 'ar' ? 'الدور' : 'Role'}</th>
                <th>{locale === 'ar' ? 'تاريخ الإنشاء' : 'Created'}</th>
              </tr>
            </thead>
            <tbody>
              {result.docs.map((u) => (
                <tr key={u.id}>
                  <td>{u.displayName ?? '—'}</td>
                  <td>{u.email}</td>
                  <td>
                    <StatusBadge tone={u.role === 'owner' ? 'ok' : 'muted'}>{u.role}</StatusBadge>
                  </td>
                  <td>{formatDateTime(u.createdAt, intlLocale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}