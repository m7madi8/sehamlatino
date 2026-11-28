import React from 'react'

/** Full logo for Payload login and branded admin contexts. */
export default function SehamAdminLogo() {
  return (
    <div className="seham-admin-logo">
      <img
        src="/brand/seham-logo-lockup.png"
        alt="Seham Latino Academy"
        width={240}
        height={56}
        style={{ display: 'block', height: 'auto', maxWidth: '240px', marginInline: 'auto' }}
      />
      <p className="seham-admin-logo__product">SEHAM Academy OS</p>
      <p className="seham-admin-logo__ar" dir="rtl">
        نظام إدارة أكاديمية سهام
      </p>
    </div>
  )
}