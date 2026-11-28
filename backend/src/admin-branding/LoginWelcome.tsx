import React from 'react'

/** Arabic welcome block shown above the Payload login form. */
export default function SehamLoginWelcome() {
  return (
    <div className="seham-login-welcome" dir="rtl" lang="ar">
      <p className="seham-login-welcome__title">أهلا بك في مساحة إدارة أكاديميتك</p>
      <p className="seham-login-welcome__lead">كل ما تحتاجينه لإدارة أكاديميتك، في مكان واحد.</p>
    </div>
  )
}