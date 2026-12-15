# Commerce operational states — manual review (Phase 2A.5)

Automatic settlement **does not** grant course access. These states require **human ops** until Phase 2B+ defines enrollment automation and refund policy.

## `ORDER_EXPIRED_PAYMENT_RECEIVED`

**Meaning:** Hyp VERIFY indicated a successful charge, but the checkout session `expiresAt` had already passed. The system **records** the transaction reference on the payment row and may set order to `processing`; it does **not** auto-mark `paid` + verified settlement.

**How admins discover**

- Student contacts support after paying; checkout shows **pending** / expired message.
- Payload Admin → Orders: `paymentStatus` not `paid`, `expiresAt` in the past.
- Payments: `providerTransactionReference` populated, `verificationStatus` still `unverified`.
- Hyp Pay portal: transaction Id matches `providerTransactionReference`.

**Review steps (no auto access, no ad-hoc refund in 2A)**

1. Confirm charge in Hyp portal (test or live) — amount, currency, transaction Id.
2. Confirm order reference matches Hyp `Order` / `Fild1`.
3. Decide product policy: honor late payment vs. cancel — **document decision**.
4. If honoring: use **future** approved admin/commerce tool or controlled DB procedure (not student self-service); ensure settlement rules (`paid` + `verified` together) are satisfied in one atomic flow.
5. If not honoring: contact student; refund only via **approved** finance process outside this phase.

**Do not:** Set `paymentStatus=paid` alone, mark payment `verified` without VERIFY audit trail, or create Enrollment manually without explicit Phase 2B policy.

---

## `SETTLEMENT_INCONSISTENT`

**Meaning:** Order and payment rows disagree (e.g. order `paid` without verified payment, or verified payment without paid order, or return could not complete atomic settlement).

**How admins discover**

- Checkout return shows **pending verification** (`payment=pending`).
- API `GET /me/orders/:reference`: `paymentSettled: false` while `paymentStatus` may be `paid`.
- Logs: `hyp-pay` event `return_processed` with code `SETTLEMENT_INCONSISTENT`.

**Review steps**

1. Lock investigation to **one** `orderReference`.
2. In Admin: order `paymentStatus`, `orderStatus`, `fulfillmentStatus`; latest payment `status`, `verificationStatus`, `providerTransactionReference`.
3. In Hyp: VERIFY outcome for that transaction Id; confirm amount/currency match order snapshot.
4. If transient (e.g. concurrent returns): retry return URL once; if `paymentSettled` becomes true, close ticket.
5. If persistent mismatch: **escalate engineering** — do not patch fields manually except via documented commerce-system tooling after root-cause.

**Do not:** Grant library access, create Enrollment, or issue refunds without finance/policy sign-off.

---

## Escalation template (support ticket)

- Student email (hashed/id only in logs if needed)
- `orderReference`
- Hyp transaction Id (if known)
- Locale (AR/EN)
- Screenshot of checkout status line (no card data)
- Timestamp of return

---

## Related codes (return / API)

| Code | User-facing bucket | Auto access |
|------|-------------------|-------------|
| `PAID_CONFIRMED` | success after VERIFY + settlement | No (2A) |
| `ORDER_EXPIRED_PAYMENT_RECEIVED` | pending | No |
| `SETTLEMENT_INCONSISTENT` | pending | No |
| `HYP_DECLINED` | failed | No |

See `STAGING_HYP_SMOKE_RUNBOOK.md` for smoke execution.