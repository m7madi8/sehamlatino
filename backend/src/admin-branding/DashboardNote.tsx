import React from 'react'

/** Branded note on the native Payload dashboard — points daily work to Academy OS. */
export default function SehamDashboardNote() {
  return (
    <div className="seham-dashboard-note" dir="rtl" lang="ar">
      <p className="seham-dashboard-note__title">لوحة التحكم الأساسية هي Academy OS</p>
      <p className="seham-dashboard-note__lead">
        إدارة الأكاديمية اليومية تتم من{' '}
        <a href="/os" style={{ color: 'var(--seham-burgundy)', fontWeight: 600 }}>
          /os
        </a>
        . هذه الواجهة تقنية ولا تظهر داخل لوحة تحكم الأكاديمية.
      </p>
    </div>
  )
}