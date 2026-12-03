import { ShieldCheck } from 'lucide-react'

import { requireAdminSession } from '@/academy-os/auth/session'
import { AdminInviteForm } from '@/academy-os/components/AdminInviteForm'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatDate } from '@/academy-os/lib/format'
import { personInitials } from '@/academy-os/lib/initials'
import { isOwner } from '@/auth/admin-roles'
import { USERS_COLLECTION } from '@/lib/constants'

function nameParts(displayName?: string | null): [string | undefined, string | undefined] {
  const [first, second] = displayName?.trim().split(/\s+/) ?? []
  return [first, second]
}

export default async function AdminsPage() {
  const { payload, locale, user } = await requireAdminSession()
  const intl = intlLocale(locale)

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
  type Admin = (typeof result.docs)[number]

  return (
    <>
      <PageHeader title={t(locale, 'navAdmins')} description={t(locale, 'adminsLead')} />
      <div className="os-stack">
        {isOwner(user) ? (
          <SectionPanel title={t(locale, 'inviteAdmin')} description={t(locale, 'inviteAdminLead')}>
            <AdminInviteForm locale={locale} />
          </SectionPanel>
        ) : (
          <p className="os-note">
            <ShieldCheck size={16} aria-hidden />
            <span>{t(locale, 'adminsOwnerOnly')}</span>
          </p>
        )}

        {result.docs.length === 0 ? (
          <EmptyState icon={ShieldCheck} title={t(locale, 'adminsEmptyTitle')} text={t(locale, 'adminsEmptyText')} />
        ) : (
          <DataTable<Admin>
            caption={t(locale, 'navAdmins')}
            rows={result.docs}
            rowKey={(u) => u.id}
            columns={[
              {
                key: 'person',
                header: t(locale, 'colName'),
                primary: true,
                render: (u) => (
                  <span className="os-table__person">
                    <span className="os-avatar" aria-hidden>
                      {personInitials(...nameParts(u.displayName), u.email)}
                    </span>
                    <span>
                      <span className="os-table__primary">
                        {u.displayName || u.email}
                        {u.id === user.id ? <span className="os-muted"> ({t(locale, 'you')})</span> : null}
                      </span>
                      <span className="os-table__sub os-ltr">{u.email}</span>
                    </span>
                  </span>
                ),
              },
              {
                key: 'role',
                header: t(locale, 'colRole'),
                render: (u) => <EnumBadge domain="adminRole" value={u.role} locale={locale} />,
              },
              {
                key: 'created',
                header: t(locale, 'colAdded'),
                render: (u) => <time dateTime={u.createdAt}>{formatDate(u.createdAt, intl)}</time>,
              },
            ]}
          />
        )}
      </div>
    </>
  )
}
