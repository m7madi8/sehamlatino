import { processCheckout } from '@/lib/commerce/checkout.minimal.example.js';

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }

  try {
    const result = await processCheckout(body, request);
    return Response.json(result);
  } catch (error) {
    const code = error.code || 'CHECKOUT_FAILED';
    const status =
      code === 'INVALID_CUSTOMER' || code === 'UNKNOWN_ITEM' ? 400 : code === 'HYP_DISABLED' ? 503 : 500;
    return Response.json({ error: error.message || 'Checkout failed', code }, { status });
  }
}