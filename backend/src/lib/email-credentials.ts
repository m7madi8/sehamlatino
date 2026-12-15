/** Resend API key — prefer RESEND_API_KEY; EMAIL_API_KEY kept for backward compatibility. */
export function resolveResendApiKey(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const resend = env.RESEND_API_KEY?.trim()
  if (resend) return resend
  const legacy = env.EMAIL_API_KEY?.trim()
  return legacy || undefined
}