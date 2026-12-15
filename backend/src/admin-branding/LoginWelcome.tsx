import React from 'react'

/** Arabic welcome block shown above the Payload login form. */
export default function SehamLoginWelcome() {
  return (
    <div className="seham-login-welcome" dir="rtl" lang="ar">
      <p className="seham-login-welcome__title">واجهة تقنية</p>
      <p className="seham-login-welcome__lead">
        لوحة التحكم الأساسية لسهام هي{' '}
        <a href="/os" style={{ color: 'var(--seham-burgundy)', fontWeight: 600 }}>
          Academy OS
        </a>
        . هذه الصفحة للإدارة التقنية فقط.
      </p>
    </div>
  )
}