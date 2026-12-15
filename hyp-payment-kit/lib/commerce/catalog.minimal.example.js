/** Replace with your real catalog — prices must only be trusted here (server-side). */
const CATALOG = {
  product: {
    'my-item': {
      id: 'my-item',
      title: { en: 'My product', ar: 'منتجي' },
      pricing: { currency: 'ILS', amount: 100 },
    },
  },
};

export function getMinimalCatalogItem(commerceType, itemId) {
  return CATALOG[commerceType]?.[itemId] || null;
}