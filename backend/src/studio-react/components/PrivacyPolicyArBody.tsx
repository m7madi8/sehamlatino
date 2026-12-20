import { PRIVACY_POLICY_AR_HTML } from '@/studio/legal/privacy-policy-ar-html'

export function PrivacyPolicyArBody() {
  return (
    <div
      className="privacy-prose bodycopy legal-document"
      // Source text is loaded from privacy-policy-ar.source.txt (canonical).
      dangerouslySetInnerHTML={{ __html: PRIVACY_POLICY_AR_HTML }}
    />
  )
}