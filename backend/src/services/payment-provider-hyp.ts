import type { DisplayCurrency } from '@/lib/catalog-currency'
import { assertIntegerMinor } from '@/lib/money-minor'
import {
  assertHypDisplayCurrency,
  createHypHostedSignSession,
  HypError,
  type HypFetchFn,
} from '@/services/hyp'
import type { HostedCheckoutIntent, PaymentProviderAdapter } from '@/services/payment-provider'
import { CommerceError } from '@/services/commerce-errors'

export type HypHostedCheckoutArgs = {
  orderReference: string
  currency: DisplayCurrency
  amountMinor: number
  customerEmail: string
  customerFirstName?: string
  customerLastName?: string
  expiresAt: string
}

function mapHypError(err: unknown): never {
  if (err instanceof HypError) {
    const status =
      err.code === 'HYP_DISABLED' ||
      err.code === 'HYP_NOT_CONFIGURED' ||
      err.code === 'HYP_LIVE_TERMINAL_FORBIDDEN' ||
      err.code === 'HYP_TEST_TERMINAL_IN_PRODUCTION' ||
      err.code === 'DEPLOYMENT_MODE_REQUIRED' ||
      err.code === 'DEPLOYMENT_MODE_INVALID' ||
      err.code === 'DEPLOYMENT_MODE_CONFLICT'
        ? 503
        : err.code === 'HYP_NETWORK' || err.code === 'HYP_SIGN_FAILED'
          ? 502
          : err.code === 'HYP_UNSUPPORTED_CURRENCY' || err.code === 'HYP_INVALID_AMOUNT'
            ? 400
            : 500
    throw new CommerceError(err.message, err.code.toLowerCase(), status)
  }
  throw err
}

export function createHypPaymentProviderAdapter(hypFetch?: HypFetchFn): PaymentProviderAdapter {
  return {
    id: 'hyp',
    async createHostedCheckoutSession(args) {
      const currency = assertHypDisplayCurrency(args.currency)
      const amountMinor = assertIntegerMinor(args.amountMinor, 'totalMinor')
      try {
        const session = await createHypHostedSignSession(
          {
            orderReference: args.orderReference,
            currency,
            amountMinor,
            customer: {
              email: args.customerEmail,
              firstName: args.customerFirstName,
              lastName: args.customerLastName,
            },
            description: 'Seham Latino',
          },
          hypFetch ? { fetch: hypFetch } : undefined,
        )
        const intent: HostedCheckoutIntent = {
          provider: 'hyp',
          sessionReference: args.orderReference,
          redirectUrl: session.redirectUrl,
          expiresAt: args.expiresAt,
        }
        return intent
      } catch (err) {
        return mapHypError(err)
      }
    },
    async verifyProviderEvent() {
      return { verified: false }
    },
  }
}