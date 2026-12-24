import { PRIVACY_POLICY_AR_HTML } from '@/studio/legal/privacy-policy-ar-html'

export function PrivacyPolicyArBody() {
  return (
    <div
      className="privacy-document"
      // Source text is loaded from privacy-policy-ar.source.txt (canonical).
      dangerouslySetInnerHTML={{ __html: PRIVACY_POLICY_AR_HTML }}
    />
  )
}