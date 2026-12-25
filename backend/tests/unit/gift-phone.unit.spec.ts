import { describe, expect, it } from 'vitest'

import { parseGiftPhone, toWesternDigits } from '@/lib/gift-phone'
import { whatsAppChatUrl } from '@/lib/whatsapp-phone'

describe('gift phone normalization', () => {
  it('converts Arabic digits and a leading zero to E.164', () => {
    expect(toWesternDigits('٠٥٢٥٣٠٠٠٠٠')).toBe('0525300000')
    expect(parseGiftPhone('+972', '0525300000', 'IL')).toMatchObject({
      ok: true,
      e164: '+972525300000',
      national: '525300000',
    })
    expect(parseGiftPhone('+972', '٠٥٢٥٣٠٠٠٠٠')).toMatchObject({
      ok: true,
      e164: '+972525300000',
    })
  })

  it('accepts Palestine, Israel, Jordan, UAE, USA, Canada, and Germany', () => {
    expect(parseGiftPhone('+970', '0591234567', 'PS').e164).toBe('+970591234567')
    expect(parseGiftPhone('+972', '0525300000', 'IL').e164).toBe('+972525300000')
    expect(parseGiftPhone('+962', '0791234567', 'JO').e164).toBe('+962791234567')
    expect(parseGiftPhone('+971', '0501234567', 'AE').e164).toBe('+971501234567')
    expect(parseGiftPhone('+1', '2025550147', 'US').e164).toBe('+12025550147')
    expect(parseGiftPhone('+1', '4165550134', 'CA').e164).toBe('+14165550134')
    expect(parseGiftPhone('+49', '015123456789', 'DE').e164).toBe('+4915123456789')
  })

  it('keeps the chosen calling code for Palestinian mobiles on +970 and +972', () => {
    expect(parseGiftPhone('+970', '0591234567', 'PS').e164).toBe('+970591234567')
    expect(parseGiftPhone('+972', '0591234567', 'IL').e164).toBe('+972591234567')
    expect(parseGiftPhone('+970', '0561234567', 'PS').e164).toBe('+970561234567')
    expect(parseGiftPhone('+972', '0561234567', 'IL').e164).toBe('+972561234567')
  })

  it('rejects incomplete or invalid numbers', () => {
    expect(parseGiftPhone('+972', '123', 'IL').ok).toBe(false)
    expect(parseGiftPhone('+972', 'abc', 'IL').ok).toBe(false)
    expect(parseGiftPhone('+1', '12345', 'US').ok).toBe(false)
  })

  it('keeps existing stored E.164 gift numbers usable for WhatsApp links', () => {
    expect(whatsAppChatUrl('+972501234567')).toBe('https://wa.me/972501234567')
  })
})
