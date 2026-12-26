import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const publicJs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/js')

describe('checkout pending confirmation UI (public JS)', () => {
  it('blocks pay button and surfaces payment_pending_confirmation copy', () => {
    const integration = fs.readFileSync(path.join(publicJs, 'academy-integration.js'), 'utf8')
    const messages = fs.readFileSync(path.join(publicJs, 'academy-messages.js'), 'utf8')
    expect(integration).toContain('payment_pending_confirmation')
    expect(integration).toContain('paymentPendingNoDoublePay')
    expect(integration).toContain('state === "processing"')
    expect(messages).toMatch(/do not pay again/i)
    expect(messages).toMatch(/لا تدفعي مجدداً|لا تبدئي دفعة/)
  })

  it('payment return page polls while pending', () => {
    const page = fs.readFileSync(path.join(publicJs, 'payment-return-page.js'), 'utf8')
    expect(page).toContain('pollReturnView')
    expect(page).toContain('do not pay again')
  })
})