/** Seham Latino — transactional email & invoice design tokens (site-aligned burgundy palette). */
export const EMAIL_BRAND = {
  /** Deep Burgundy — primary headings, emphasis */
  deepBurgundy: '#1C040A',
  /** @deprecated use deepBurgundy */
  deepWine: '#1C040A',
  oxblood: '#3E181E',
  burgundy: '#672F2B',
  warmBurgundy: '#7F423A',
  mutedBurgundy: '#A06253',
  warmIvory: '#F4F4F0',
  /** Accent foil — rules & borders, not a primary fill */
  champagne: '#BB9784',
  card: '#FFFFFF',
  /** Burgundy-tinted divider (not warm gray-brown) */
  border: '#E0D4D0',
  /** Main body text — oxblood for burgundy-forward readability */
  ink: '#3E181E',
  /** Labels, hints, footer secondary */
  secondary: '#A06253',
  ctaText: '#FFFFFF',
  /** Soft panels (gift quote, invoice party blocks) */
  giftAccent: '#F2EBE9',
  /** Payment / info strips */
  surfaceTint: '#F4F0EE',
} as const

export const EMAIL_LAYOUT = {
  maxWidth: 560,
  contentPaddingX: 28,
  contentPaddingY: 32,
  logoWidth: 168,
  logoHeight: 48,
} as const