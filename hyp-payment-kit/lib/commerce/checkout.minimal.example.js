/**
 * Minimal Hyp checkout for a new project (single catalog item).
 * Wire app/api/commerce/checkout/route.js to processCheckout from HERE instead of checkout.nawal-reference.js
 *
 * Requires: catalog.minimal.example.js, orders, payment, checkout-guards
 */
import { assertCheckoutPrerequisites } from './checkout-guards.js';
import { buildOrder, buildOrderItem, insertOrder, insertOrderItem, siteUrlFromRequest } from './orders.js';
import { createPaymentSession } from './payment/index.js';
import { ORDER_STATUS, PAYMENT_STATUS } from './constants.js';
import { getMinimalCatalogItem } from './catalog.minimal.example.js';

function clean(v) {
  return String(v || '').trim();
}

function validateCustomer(customer) {
  const fullName = clean(customer?.fullName);
  const phone = clean(customer?.phone);
  if (!fullName || fullName.length < 2) {
    const e = new Error('Please enter your name');
    e.code = 'INVALID_CUSTOMER';
    throw e;
  }
  if (!phone || phone.replace(/\D/g, '').length < 8) {
    const e = new Error('Please enter a valid phone number');
    e.code = 'INVALID_CUSTOMER';
    throw e;
  }
  return { fullName, phone, email: clean(customer?.email), city: clean(customer?.city) };
}

export async function processCheckout(body, request) {
  assertCheckoutPrerequisites({ paymentMethod: body?.payment || 'hyp' });

  const commerceType = clean(body.commerceType) || 'product';
  const itemId = clean(body.itemId);
  const item = getMinimalCatalogItem(commerceType, itemId);
  if (!item) {
    const e = new Error('Unknown item');
    e.code = 'UNKNOWN_ITEM';
    throw e;
  }

  const customer = validateCustomer(body.customer);
  const quantity = Math.max(1, Number(body.quantity) || 1);
  const amount = item.pricing.amount * quantity;
  const chargeAmount = Math.min(amount, Math.max(0, Number(body.chargeAmount) || amount));

  const origin = siteUrlFromRequest(request);
  const cancelUrl = clean(body.cancelUrl) || `${origin}/?payment=cancelled`;
  const order = buildOrder({
    customer,
    status: ORDER_STATUS.PENDING,
    payment_status: PAYMENT_STATUS.PENDING,
    payment_method: 'hyp',
    metadata: {
      commerceType,
      itemId,
      chargeAmount,
      paymentKind: chargeAmount < amount ? 'deposit' : 'full',
      amountDue: amount,
    },
  });

  await insertOrder(order);
  const line = buildOrderItem({
    order_id: order.id,
    commerce_type: commerceType,
    item_id: itemId,
    title: item.title.en,
    quantity,
    unit_price: item.pricing.amount,
    currency: item.pricing.currency,
    metadata: {},
  });
  await insertOrderItem(line);

  const session = await createPaymentSession({
    method: 'hyp',
    order,
    items: [line],
    successUrl: `${origin}/api/payment/hyp/return`,
    cancelUrl,
    chargeAmount,
    paymentKind: order.metadata.paymentKind,
    description: item.title.en,
  });

  return { ok: true, orderId: order.id, url: session.url, via: 'hyp' };
}