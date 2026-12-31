/** Normalize dial code (+972) and national digits to E.164-ish storage. */
export function parseWhatsAppPhone(countryCode: string, nationalNumber: string): {
  ok: boolean
  e164?: string
  code?: string
  national?: string
} {
  const code = countryCode.trim().replace(/\s/g, '')
  const national = nationalNumber.trim().replace(/[\s\-()]/g, '')
  if (!code || !national) return { ok: false }
  if (!/^\+\d{1,4}$/.test(code)) return { ok: false }
  if (!/^\d{6,14}$/.test(national)) return { ok: false }
  return { ok: true, e164: `${code}${national}`, code, national }
}

export function whatsAppChatUrl(e164: string, text?: string): string {
  const digits = e164.replace(/\D/g, '')
  const base = `https://wa.me/${digits}`
  if (!text?.trim()) return base
  return `${base}?text=${encodeURIComponent(text.trim())}`
}

export type ResolvedWhatsAppPhone =
  | { ok: true; e164: string; code: string; national: string }
  | { ok: false; code: 'required' | 'invalid' }

/** Require dial code + national digits for every service / support request. */
export function resolveWhatsAppPhone(countryCode: string, nationalNumber: string): ResolvedWhatsAppPhone {
  const code = countryCode.trim()
  const national = nationalNumber.trim().replace(/[\s\-()]/g, '')
  if (!code || !national) return { ok: false, code: 'required' }
  const phone = parseWhatsAppPhone(countryCode, nationalNumber)
  if (!phone.ok || !phone.e164 || !phone.code || !phone.national) return { ok: false, code: 'invalid' }
  return { ok: true, e164: phone.e164, code: phone.code, national: phone.national }
}