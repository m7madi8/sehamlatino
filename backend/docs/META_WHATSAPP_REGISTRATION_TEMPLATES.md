# Meta WhatsApp — registration templates (submit for approval)

## 1) `seham_payment_link` — after staff approval

**When sent:** Registration request → `payment_pending`, Hyp hosted URL issued.  
**Not sent by email** — WhatsApp only.

| Env | Value |
| --- | ----- |
| `WHATSAPP_PAYMENT_TEMPLATE_NAME` | `seham_payment_link` |
| `WHATSAPP_PAYMENT_TEMPLATE_LANGUAGE` | `ar` (or `en_US` for English) |

### Body parameters (in order)

1. `{{1}}` — Customer first name or full name (e.g. `سارة`)
2. `{{2}}` — Service title (e.g. `كورس ليدي ستايل أونلاين`)
3. `{{3}}` — Formatted amount with currency (e.g. `₪450`)
4. `{{4}}` — Hyp hosted checkout URL (long URL; use URL button in template if Meta allows)

### Suggested Arabic body (Marketing/Utility per your Meta category)

```
مرحبًا {{1}}،
تمت الموافقة على تسجيلك في {{2}}.
المبلغ: {{3}}
لإتمام الدفع استخدمي الرابط التالي:
{{4}}
```

---

## 2) `seham_payment_confirmed` — after Hyp VERIFY + settlement

**When sent:** Order paid; registration → `paid` / `completed`.

| Env | Value |
| --- | ----- |
| `WHATSAPP_PAYMENT_CONFIRMED_TEMPLATE_NAME` | `seham_payment_confirmed` |
| `WHATSAPP_PAYMENT_CONFIRMED_TEMPLATE_LANGUAGE` | `ar` |

### Body parameters (in order)

1. `{{1}}` — Customer name
2. `{{2}}` — Service title
3. `{{3}}` — Formatted paid amount
4. `{{4}}` — Order reference (e.g. `ORD-20261224-ABC`)

### Suggested Arabic body

```
شكرًا {{1}}!
استلمنا دفعك مقابل {{2}} بمبلغ {{3}}.
رقم الطلب: {{4}}
```

---

## Idempotency (code)

- Payment link: `registration_payment:{requestReference}`
- Payment confirmed: `registration_paid:{requestReference}:{orderReference}`

Retries: worker + OS “إعادة إرسال واتساب الدفع” when `whatsappStatus=failed` and `whatsappAttempts < 5`.