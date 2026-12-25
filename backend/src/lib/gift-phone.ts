import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js/max'

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩'
const EASTERN_ARABIC = '۰۱۲۳۴۵۶۷۸۹'
const PALESTINIAN_MOBILE = /^(56|59)\d{7}$/
const PINNED_COUNTRIES: CountryCode[] = ['PS', 'IL', 'JO']

export type GiftPhoneParseResult = {
  ok: boolean
  e164?: string
  code?: string
  national?: string
  country?: string
}

export function toWesternDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (char) => {
    const arabic = ARABIC_INDIC.indexOf(char)
    if (arabic >= 0) return String(arabic)
    const eastern = EASTERN_ARABIC.indexOf(char)
    return eastern >= 0 ? String(eastern) : char
  })
}

function callingDigits(countryCode: string): string {
  return toWesternDigits(countryCode).replace(/[^\d]/g, '')
}

function uniqueCountryForCallingCode(code: string): CountryCode | undefined {
  const matches = getCountries().filter((country) => getCountryCallingCode(country) === code)
  return matches.length === 1 ? matches[0] : undefined
}

function palestinianDualE164(callingCode: string, national: string): string | null {
  if (callingCode !== '970' && callingCode !== '972') return null
  if (!PALESTINIAN_MOBILE.test(national)) return null
  const palestine = parsePhoneNumberFromString(`+970${national}`)
  const israel = parsePhoneNumberFromString(`+972${national}`)
  if (palestine?.isValid() || israel?.isValid()) return `+${callingCode}${national}`
  return null
}

function success(e164: string, code: string, national: string, country?: string): GiftPhoneParseResult {
  return { ok: true, e164, code: `+${code}`, national, country }
}

/**
 * Normalize a gift buyer/recipient phone to E.164.
 * Keeps the calling code the user chose, including Palestinian mobiles on +970 and +972.
 */
export function parseGiftPhone(
  countryCode: string,
  nationalNumber: string,
  countryIso?: string,
): GiftPhoneParseResult {
  const selectedCode = callingDigits(countryCode)
  if (!selectedCode || selectedCode.length > 4) return { ok: false }

  let raw = toWesternDigits(String(nationalNumber ?? '')).trim()
  if (!raw) return { ok: false }
  raw = raw.replace(/[\s\-().]/g, '')

  if (raw.startsWith('00')) raw = `+${raw.slice(2)}`

  const iso = (countryIso || '').trim().toUpperCase()
  const selectedCountry = (getCountries() as string[]).includes(iso)
    ? (iso as CountryCode)
    : uniqueCountryForCallingCode(selectedCode)

  if (raw.startsWith('+')) {
    const international = parsePhoneNumberFromString(raw)
    const intlNational = international?.nationalNumber ? String(international.nationalNumber) : ''
    const dual = palestinianDualE164(selectedCode, intlNational)
    if (dual && international?.countryCallingCode === selectedCode) {
      return success(dual, selectedCode, intlNational, selectedCountry)
    }
    if (international?.isValid() && international.countryCallingCode === selectedCode) {
      return success(
        `+${selectedCode}${international.nationalNumber}`,
        selectedCode,
        String(international.nationalNumber),
        international.country || selectedCountry,
      )
    }
    if (international?.isValid() && international.number) {
      return success(
        international.number,
        String(international.countryCallingCode),
        String(international.nationalNumber),
        international.country,
      )
    }
    return { ok: false }
  }

  let national = raw.replace(/\D/g, '')
  if (national.startsWith(selectedCode) && national.length > selectedCode.length + 5) {
    national = national.slice(selectedCode.length)
  }
  national = national.replace(/^0+/, '')
  if (!national) return { ok: false }

  const dual = palestinianDualE164(selectedCode, national)
  if (dual) return success(dual, selectedCode, national, selectedCountry)

  const parsed = selectedCountry
    ? parsePhoneNumberFromString(national, selectedCountry)
    : parsePhoneNumberFromString(`+${selectedCode}${national}`)

  if (!parsed?.isValid() || !parsed.nationalNumber) return { ok: false }
  if (String(parsed.countryCallingCode) !== selectedCode) return { ok: false }

  return success(
    `+${selectedCode}${parsed.nationalNumber}`,
    selectedCode,
    String(parsed.nationalNumber),
    parsed.country || selectedCountry,
  )
}

export function isPinnedGiftCountry(iso: string): boolean {
  return PINNED_COUNTRIES.includes(iso as CountryCode)
}
