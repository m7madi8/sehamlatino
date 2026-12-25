import { describe, expect, it } from 'vitest'

import { assertHostedCheckoutOrderOwnership } from '@/services/checkout-hosted-payment'
import { CommerceError } from '@/services/commerce-errors'
import type { Order, Student } from '@/payload-types'

function order(partial: Partial<Order> & { id: number; orderReference: string }): Order {
  return {
    id: partial.id,
    orderReference: partial.orderReference,
    student: partial.student,
    registrationRequest: partial.registrationRequest,
    currency: partial.currency ?? 'ILS',
    totalMinor: partial.totalMinor ?? 100,
    subtotalMinor: partial.subtotalMinor ?? 100,
    orderStatus: partial.orderStatus ?? 'pending',
    paymentStatus: partial.paymentStatus ?? 'unpaid',
    fulfillmentStatus: partial.fulfillmentStatus ?? 'unfulfilled',
    updatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  } as Order
}

const student = { id: 42, email: 's@test.example' } as Student

describe('assertHostedCheckoutOrderOwnership', () => {
  it('allows guest checkout on order without student', () => {
    expect(() =>
      assertHostedCheckoutOrderOwnership(order({ id: 1, orderReference: 'SEA-1' }), null),
    ).not.toThrow()
  })

  it('allows student session when order.student matches', () => {
    expect(() =>
      assertHostedCheckoutOrderOwnership(
        order({ id: 1, orderReference: 'SEA-1', student: 42 }),
        student,
      ),
    ).not.toThrow()
  })

  it('rejects student session when order belongs to another student', () => {
    expect(() =>
      assertHostedCheckoutOrderOwnership(
        order({ id: 1, orderReference: 'SEA-1', student: 99 }),
        student,
      ),
    ).toThrow(CommerceError)
  })

  it('rejects guest checkout on student-owned order without registration context', () => {
    expect(() =>
      assertHostedCheckoutOrderOwnership(
        order({ id: 1, orderReference: 'SEA-1', student: 42 }),
        null,
      ),
    ).toThrow(/Order does not belong to this checkout/)
  })

  it('allows staff registration checkout on student-owned registration order', () => {
    expect(() =>
      assertHostedCheckoutOrderOwnership(
        order({
          id: 1,
          orderReference: 'SEA-1',
          student: 42,
          registrationRequest: 7,
        }),
        null,
        { registrationRequestId: 7 },
      ),
    ).not.toThrow()
  })

  it('rejects registration context when request id does not match', () => {
    expect(() =>
      assertHostedCheckoutOrderOwnership(
        order({
          id: 1,
          orderReference: 'SEA-1',
          student: 42,
          registrationRequest: 7,
        }),
        null,
        { registrationRequestId: 8 },
      ),
    ).toThrow(/Order does not belong to this checkout/)
  })
})