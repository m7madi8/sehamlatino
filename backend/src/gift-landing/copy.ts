export type GiftLocale = 'ar' | 'en'

export type GiftCopy = {
  dir: 'rtl' | 'ltr'
  brand: string
  loading: string
  sealedKicker: string
  sealedFrom: (sender: string) => string
  sealedTo: (recipient: string) => string
  sealedAnonymousTo: string
  welcomeTitle: string
  receiveGift: string
  receiving: string
  sealButton: string
  sealHint: string
  opening: string
  continueLabel: string
  codeLabel: string
  codePending: string
  openedKicker: (sender: string | null) => string
  greeting: (recipient: string | null) => string
  messageLabel: string
  validUntil: (date: string) => string
  redeemNow: string
  redeeming: string
  showCode: string
  revealing: string
  modalTitle: string
  modalBody: string
  modalCopy: string
  modalCopied: string
  modalClose: string
  modalFoot: string
  retry: string
  homeCta: string
  homeHref: string
  errors: Record<string, string>
  states: Record<
    'invalid' | 'unpaid' | 'expired' | 'revoked' | 'already_redeemed',
    { title: string; body: string }
  >
}

const ar: GiftCopy = {
  dir: 'rtl',
  brand: 'سهام لاتينو',
  loading: 'نجهّز هديتك…',
  sealedKicker: 'هدية في انتظارك',
  sealedFrom: (sender) => `من ${sender}`,
  sealedTo: (recipient) => `إلى ${recipient}`,
  sealedAnonymousTo: 'هدية خاصة لك',
  welcomeTitle: 'تهانينا',
  receiveGift: 'استلام الهدية',
  receiving: 'لحظة…',
  sealButton: 'استلام الهدية',
  sealHint: 'البطاقة تظهر بعد الاستلام',
  opening: 'نجهّز بطاقة الهدية',
  continueLabel: 'متابعة',
  codeLabel: 'رمز الاسترداد',
  codePending: 'يظهر الرمز على البطاقة',
  openedKicker: (sender) => (sender ? `هدية من ${sender}` : 'هدية لك'),
  greeting: (recipient) => (recipient ? `إلى ${recipient}` : 'هديتك وصلت'),
  messageLabel: 'رسالة لك',
  validUntil: (date) => `صالحة حتى ${date}`,
  redeemNow: 'استخدام الهدية الآن',
  redeeming: 'لحظة…',
  showCode: 'إظهار كود الهدية',
  revealing: 'جارٍ الإظهار…',
  modalTitle: 'كود هديتك',
  modalBody: 'احتفظ بهذا الكود في مكان آمن. يمكنك إدخاله في صفحة استخدام الهدية في أي وقت.',
  modalCopy: 'نسخ الكود',
  modalCopied: 'تم النسخ',
  modalClose: 'إغلاق',
  modalFoot: 'الكود يُستخدم مرة واحدة فقط.',
  retry: 'إعادة المحاولة',
  homeCta: 'زيارة سهام لاتينو',
  homeHref: '/',
  errors: {
    network: 'تعذّر الاتصال. تحقق من الإنترنت ثم أعد المحاولة.',
    rate_limited: 'محاولات كثيرة خلال وقت قصير. انتظر قليلًا ثم أعد المحاولة.',
    code_unavailable: 'الكود غير متاح مؤقتًا. حاول بعد قليل أو تواصل معنا.',
    not_opened: 'يرجى فتح الهدية أولًا.',
    unknown: 'حدث خطأ غير متوقع. أعد المحاولة.',
  },
  states: {
    unpaid: {
      title: 'لم يتم تأكيد الدفع',
      body: 'ستصبح هذه الهدية متاحة بعد إكمال الدفع.',
    },
    invalid: {
      title: 'هذا الرابط غير صالح',
      body: 'تأكد من نسخ الرابط كاملًا، أو اطلب من مُرسل الهدية إعادة إرساله.',
    },
    expired: {
      title: 'انتهت صلاحية هذه الهدية',
      body: 'للأسف مضى وقت استخدام هذه الهدية. تواصل معنا وسنساعدك بكل سرور.',
    },
    revoked: {
      title: 'هذه الهدية لم تعد متاحة',
      body: 'تم إيقاف هذه الهدية. إن كنت تعتقد أن هناك خطأ، تواصل معنا.',
    },
    already_redeemed: {
      title: 'تم استخدام هذه الهدية بالفعل',
      body: 'هديتك مفعّلة على حسابك. يمكنك متابعة رحلتك من حسابك في سهام لاتينو.',
    },
  },
}

const en: GiftCopy = {
  dir: 'ltr',
  brand: 'Seham Latino',
  loading: 'Preparing your gift…',
  sealedKicker: 'A gift is waiting for you',
  sealedFrom: (sender) => `From ${sender}`,
  sealedTo: (recipient) => `For ${recipient}`,
  sealedAnonymousTo: 'For you',
  welcomeTitle: 'Congratulations',
  receiveGift: 'Receive your gift',
  receiving: 'One moment…',
  sealButton: 'Receive your gift',
  sealHint: 'Your card appears when you receive it',
  opening: 'Preparing your card',
  continueLabel: 'Continue',
  codeLabel: 'Redemption code',
  codePending: 'Your code will appear on the card',
  openedKicker: (sender) => (sender ? `A gift from ${sender}` : 'A gift for you'),
  greeting: (recipient) => (recipient ? `For ${recipient}` : 'Your gift has arrived'),
  messageLabel: 'A note for you',
  validUntil: (date) => `Valid until ${date}`,
  redeemNow: 'Redeem your gift',
  redeeming: 'One moment…',
  showCode: 'Show my gift code',
  revealing: 'Revealing…',
  modalTitle: 'Your gift code',
  modalBody: 'Keep this code somewhere safe. You can enter it on the redeem page whenever you are ready.',
  modalCopy: 'Copy code',
  modalCopied: 'Copied',
  modalClose: 'Close',
  modalFoot: 'The code can be used once.',
  retry: 'Try again',
  homeCta: 'Visit Seham Latino',
  homeHref: '/en',
  errors: {
    network: 'We could not reach the server. Check your connection and try again.',
    rate_limited: 'Too many attempts in a short time. Please wait a moment and try again.',
    code_unavailable: 'The code is temporarily unavailable. Try again shortly or contact us.',
    not_opened: 'Please open the gift first.',
    unknown: 'Something went wrong. Please try again.',
  },
  states: {
    unpaid: {
      title: 'Payment is not confirmed',
      body: 'This gift will be available after the purchaser completes payment.',
    },
    invalid: {
      title: 'This link is not valid',
      body: 'Make sure you copied the whole link, or ask the sender to resend it.',
    },
    expired: {
      title: 'This gift has expired',
      body: 'The time to use this gift has passed. Contact us and we will gladly help.',
    },
    revoked: {
      title: 'This gift is no longer available',
      body: 'This gift has been withdrawn. If you think this is a mistake, please contact us.',
    },
    already_redeemed: {
      title: 'This gift has already been used',
      body: 'Your gift is active on your account. Continue your journey from your Seham Latino account.',
    },
  },
}

export function getGiftCopy(locale: GiftLocale): GiftCopy {
  return locale === 'en' ? en : ar
}

export function parseGiftLocale(raw: string | string[] | undefined): GiftLocale {
  const value = Array.isArray(raw) ? raw[0] : raw
  return value?.toLowerCase() === 'en' ? 'en' : 'ar'
}
