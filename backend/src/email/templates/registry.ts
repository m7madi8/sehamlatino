import { invoiceEmailTemplate } from '@/email/templates/invoice-email'
import { giftDeliveryTemplate } from '@/email/templates/gift-delivery'
import { giftPurchaseConfirmationTemplate } from '@/email/templates/gift-purchase-confirmation'
import { giftRedemptionTemplate } from '@/email/templates/gift-redemption'
import { courseAccessGrantedTemplate } from '@/email/templates/course-access-granted'
import { orderConfirmationTemplate } from '@/email/templates/order-confirmation'
import { paymentConfirmationTemplate } from '@/email/templates/payment-confirmation'
import {
  privateLessonApprovedTemplate,
  type PrivateLessonApprovedData,
} from '@/email/templates/private-lesson-approved'
import { privateLessonReceivedTemplate } from '@/email/templates/private-lesson-received'
import { privateLessonRejectedTemplate } from '@/email/templates/private-lesson-rejected'
import { registrationPaymentRequiredTemplate } from '@/email/templates/registration-payment-required'
import { registrationRequestReceivedTemplate } from '@/email/templates/registration-request-received'
import type { NotificationType } from '@/lib/gift-constants'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { safeValidatePaymentCheckoutUrl } from '@/lib/validate-payment-url'
export type RenderedEmail = {
  subject: string
  html: string
  text: string
}

export type TemplateRenderResult =
  | { ok: true; email: RenderedEmail }
  | { ok: false; reason: string }

type RenderContext = {
  allowedOrigins: string[]
}

export function renderNotificationEmail(
  notificationType: NotificationType,
  locale: 'ar' | 'en',
  payload: Record<string, unknown>,
  ctx: RenderContext,
): TemplateRenderResult {
  switch (notificationType) {
    case 'gift_delivery':
      return {
        ok: true,
        email: giftDeliveryTemplate(
          locale,
          {
            recipientName: payload.recipientName as string | undefined,
            senderName: payload.senderName as string | undefined,
            giftUrl: payload.giftUrl as string | undefined,
            giftMessage: payload.giftMessage as string | undefined,
          },
          ctx.allowedOrigins,
        ),
      }
    case 'gift_purchase_confirmation':
      return {
        ok: true,
        email: giftPurchaseConfirmationTemplate(locale, {
          customerName: payload.customerName as string | undefined,
          recipientName: payload.recipientName as string | undefined,
          giftTitle: payload.giftTitle as string | undefined,
          orderReference: payload.orderReference as string | undefined,
          giftReference: payload.giftReference as string | undefined,
          deliveredViaWhatsApp: payload.deliveredViaWhatsApp === true,
          whatsappSending: payload.whatsappSending === true,
          whatsappRetrying: payload.whatsappRetrying === true,
          deliveredViaEmail: payload.deliveredViaEmail === true,
        }),
      }
    case 'gift_redemption_confirmation':
      return {
        ok: true,
        email: giftRedemptionTemplate(
          locale,
          {
            courseTitle: payload.courseTitle as string | undefined,
            libraryUrl: payload.libraryUrl as string | undefined,
          },
          ctx.allowedOrigins,
        ),
      }
    case 'private_lesson_request_received':
      return {
        ok: true,
        email: privateLessonReceivedTemplate(locale, payload),
      }
    case 'private_lesson_request_approved': {
      const currency =
        typeof payload.currency === 'string' && isDisplayCurrency(payload.currency)
          ? payload.currency
          : undefined
      return {
        ok: true,
        email: privateLessonApprovedTemplate(
          locale,
          {
            ...(payload as PrivateLessonApprovedData),
            currency,
          },
          ctx.allowedOrigins,
        ),
      }
    }
    case 'private_lesson_request_rejected':
      return {
        ok: true,
        email: privateLessonRejectedTemplate(locale, {
          fullName: payload.fullName as string | undefined,
          offeringTitle: payload.offeringTitle as string | undefined,
          requestReference: payload.requestReference as string | undefined,
          customerRejectionReason: payload.customerRejectionReason as string | undefined,
        }),
      }
    case 'registration_request_received':
      return {
        ok: true,
        email: registrationRequestReceivedTemplate(locale, {
          fullName: payload.fullName as string | undefined,
          serviceTitle:
            (payload.serviceTitle as string | undefined) ?? (payload.offeringTitle as string | undefined),
          lineItemTitle: payload.lineItemTitle as string | undefined,
          packageLabel: payload.packageLabel as string | undefined,
          requestReference: payload.requestReference as string | undefined,
        }),
      }
    case 'registration_payment_link': {
      const paymentUrl = typeof payload.paymentUrl === 'string' && /^https:\/\/www\.sehamlatino\.co\/pay\/[a-f\d]{64}$/i.test(payload.paymentUrl)
        ? payload.paymentUrl
        : typeof payload.paymentUrl === 'string' ? safeValidatePaymentCheckoutUrl(payload.paymentUrl) : null
      if (!paymentUrl) {
        return { ok: false, reason: 'registration_payment_url_not_ready' }
      }
      const currency =
        typeof payload.currency === 'string' && isDisplayCurrency(payload.currency)
          ? payload.currency
          : undefined
      return {
        ok: true,
        email: registrationPaymentRequiredTemplate(
          locale,
          {
            fullName: payload.fullName as string | undefined,
            serviceTitle:
              (payload.serviceTitle as string | undefined) ??
              (payload.offeringTitle as string | undefined),
            lineItemTitle: payload.lineItemTitle as string | undefined,
            packageLabel: payload.packageLabel as string | undefined,
            subtotalMinor:
              typeof payload.subtotalMinor === 'number' ? payload.subtotalMinor : undefined,
            discountMinor:
              typeof payload.discountMinor === 'number' ? payload.discountMinor : undefined,
            totalMinor: typeof payload.totalMinor === 'number' ? payload.totalMinor : undefined,
            finalPriceMinor:
              typeof payload.finalPriceMinor === 'number' ? payload.finalPriceMinor : undefined,
            currency,
            promoCode: typeof payload.promoCode === 'string' ? payload.promoCode : undefined,
            agreementDetails:
              typeof payload.agreementDetails === 'string' ? payload.agreementDetails : undefined,
            requestReference: payload.requestReference as string | undefined,
            orderReference: payload.orderReference as string | undefined,
            paymentUrl,
            isReminder: payload.isReminder === true,
          },
          ctx.allowedOrigins,
        ),
      }
    }
    case 'registration_rejected':
      return {
        ok: true,
        email: privateLessonRejectedTemplate(locale, {
          fullName: payload.fullName as string | undefined,
          offeringTitle:
            (payload.serviceTitle as string | undefined) ??
            (payload.offeringTitle as string | undefined),
          requestReference: payload.requestReference as string | undefined,
          customerRejectionReason:
            typeof payload.customerRejectionReason === 'string'
              ? payload.customerRejectionReason
              : undefined,
        }),
      }
    case 'order_confirmation': {
      const currency =
        typeof payload.currency === 'string' && isDisplayCurrency(payload.currency)
          ? payload.currency
          : undefined
      return {
        ok: true,
        email: orderConfirmationTemplate(
          locale,
          {
            customerName: payload.customerName as string | undefined,
            courseTitle: payload.courseTitle as string | undefined,
            orderReference: payload.orderReference as string | undefined,
            invoiceNumber: payload.invoiceNumber as string | undefined,
            invoiceUrl: payload.invoiceUrl as string | undefined,
            amountMinor: typeof payload.amountMinor === 'number' ? payload.amountMinor : undefined,
            discountMinor: typeof payload.discountMinor === 'number' ? payload.discountMinor : undefined,
            currency,
          },
          ctx.allowedOrigins,
        ),
      }
    }
    case 'course_access_granted':
      return {
        ok: true,
        email: courseAccessGrantedTemplate(
          locale,
          {
            customerName: payload.customerName as string | undefined,
            courseTitle: payload.courseTitle as string | undefined,
            libraryUrl: payload.libraryUrl as string | undefined,
          },
          ctx.allowedOrigins,
        ),
      }
    case 'payment_confirmation': {
      const currency =
        typeof payload.currency === 'string' && isDisplayCurrency(payload.currency)
          ? payload.currency
          : undefined
      if (typeof payload.amountMinor !== 'number' || !currency || !payload.orderReference) {
        return { ok: false, reason: 'payment_confirmation_missing_settlement_fields' }
      }
      return {
        ok: true,
        email: paymentConfirmationTemplate(
          locale,
          {
            customerName: payload.customerName as string | undefined,
            orderReference: payload.orderReference as string,
            amountMinor: payload.amountMinor as number,
            currency,
            productTitle: payload.productTitle as string | undefined,
            paidAt: payload.paidAt as string | undefined,
            invoiceUrl: payload.invoiceUrl as string | undefined,
          },
          ctx.allowedOrigins,
        ),
      }
    }
    case 'invoice_email': {
      const rendered = invoiceEmailTemplate(
        locale,
        {
          customerName: payload.customerName as string | undefined,
          orderReference: payload.orderReference as string | undefined,
          invoiceUrl: payload.invoiceUrl as string | undefined,
          invoiceNumber: payload.invoiceNumber as string | undefined,
          amountMinor: typeof payload.amountMinor === 'number' ? payload.amountMinor : undefined,
          currency:
            typeof payload.currency === 'string' && isDisplayCurrency(payload.currency)
              ? payload.currency
              : undefined,
          issuedAt: payload.issuedAt as string | undefined,
          productTitle: payload.productTitle as string | undefined,
          packageLabel: payload.packageLabel as string | undefined,
          registrationRequestReference: payload.registrationRequestReference as string | undefined,
          isRegistrationOrder: payload.isRegistrationOrder === true,
        },
        ctx.allowedOrigins,
      )
      if (!rendered) return { ok: false, reason: 'invoice_url_not_ready' }
      return { ok: true, email: rendered }
    }
    case 'email_verify':
    case 'password_reset':
    case 'admin_alert':
      return { ok: false, reason: 'template_not_implemented' }
    default:
      return { ok: false, reason: 'unknown_notification_type' }
  }
}
