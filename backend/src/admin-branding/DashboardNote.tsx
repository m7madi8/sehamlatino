import React from 'react'

/** Branded note on the native Payload dashboard — points daily work to Academy OS. */
export default function SehamDashboardNote() {
  return (
    <div className="seham-dashboard-note" dir="rtl" lang="ar">
      <p className="seham-dashboard-note__title">إدارة المحتوى المتقدمة</p>
      <p className="seham-dashboard-note__lead">
        العمليات اليومية تتم عبر{' '}
        <a href="/os" style={{ color: 'var(--seham-burgundy)', fontWeight: 600 }}>
          SEHAM Academy OS
        </a>
        . هذه الواجهة مخصّصة للإدارة التقنية للمجموعات والحقول.
      </p>
    </div>
  )
}