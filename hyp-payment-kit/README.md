# Hyp Payment Kit (من مشروع Nawal Yoga)

حزمة جاهزة للنسخ إلى مشروع **Next.js (App Router)** جديد مع Supabase.  
المصدر: `nawal-omar` — لا تنسخ الموقع كاملًا؛ هذا المجلد فقط.

## هيكل المجلد

```
hyp-payment-kit/
├── README.md
├── .env.example
├── docs/hyp-pay.md              # توثيق Hyp الكامل
├── supabase/migrations/         # جداول الطلبات والدفع
├── lib/commerce/
│   ├── payment/                 # Hyp + تأكيد + محاولات
│   ├── orders.js, supabase.js, constants.js, …
│   ├── checkout.nawal-reference.js   # المرجع الكامل من Nawal (لا تستخدمه مباشرة)
│   ├── checkout.minimal.example.js   # checkout مبسّط لمنتج واحد
│   ├── catalog.minimal.example.js
│   └── legacy-update.stub.js         # بديل إن لم يكن عندك retreat_requests
├── app/api/
│   ├── commerce/checkout/route.js
│   ├── commerce/payment-options/route.js
│   ├── payment/hyp/return/route.js
│   └── …/*.minimal.example.js        # نسخ مبسّطة
└── public/
    ├── js/hyp-pay-loading.js
    ├── css/hyp-pay-loading.css (+ hyp-pay-methods.css)
    └── legacy/js/
        ├── hyp-pay-method-picker.js
        └── checkout-hyp.client.example.js
```

## خطوات التركيب في المشروع الجديد

### 1) نسخ الملفات

| من `hyp-payment-kit` | إلى مشروعك |
|----------------------|------------|
| `lib/commerce/` | `lib/commerce/` (دمج — لا تحذف كودك) |
| `app/api/commerce/` | `app/api/commerce/` |
| `app/api/payment/hyp/` | `app/api/payment/hyp/` |
| `public/js`, `public/css` | `public/` |
| `public/legacy/` | `public/legacy/` (أو عدّل المسارات في HTML) |

في `jsconfig.json` / `tsconfig.json` تأكد من alias:

```json
"paths": { "@/*": ["./*"] }
```

### 2) قاعدة البيانات

شغّل ملفات `supabase/migrations/*.sql` بالترتيب الرقمي في Supabase SQL Editor.

### 3) متغيرات البيئة

انسخ `.env.example` إلى `.env.local` واملأ القيم.  
في بوابة Hyp: **Success URL** = `HYP_RETURN_URL` (مثلاً `https://your-domain.com/api/payment/hyp/return`).

### 4) Checkout

**مشروع بسيط:**  
- فعّل `checkout.minimal.example.js` + `catalog.minimal.example.js`  
- استبدل `app/api/commerce/checkout/route.js` بـ `route.minimal.example.js` (أو غيّر الاستيراد إلى `checkout.minimal.example.js`)  
- بدّل `legacy-update.js` بـ `legacy-update.stub.js` إن لم تستخدم `retreat_requests`

**مشروع كبير (مثل Nawal):** راجع `checkout.nawal-reference.js` وانسخ الأجزاء التي تحتاجها (كتالوج، سعة، مرايا).

### 5) الواجهة

1. حمّل CSS: `hyp-pay-loading.css`, `hyp-pay-methods.css`  
2. Scripts: `hyp-pay-method-picker.js`, `hyp-pay-loading.js`, ثم `checkout-hyp.client.example.js` (عدّله لـ `itemId` ونموذجك)  
3. في النموذج: mount `#hypPayMethodsMount`  
4. التدفق: `GET /api/commerce/payment-options` → `POST /api/commerce/checkout` → `location.href = data.url`

### 6) صفحة شكر

أنشئ `/payment/thanks` أو استخدم `return/route.minimal.example.js` الذي يوجّه إلى مسارك.

## اختبار

1. تيرمنال Hyp تجريبي يبدأ بـ `00100` + `HYP_PAYMENTS_ENABLED=true`  
2. `NAWAL_DEPLOYMENT_MODE=staging` على الاستضافة التجريبية  
3. طلب تجريبي → Hyp → عودة → `commerce_orders.payment_status = paid`

## تحديث الحزمة من Nawal

أعد نسخ مجلد `hyp-payment-kit` من هذا المستودى عند تحديث تكامل Hyp في Nawal.