import type { OsLocale } from '@/academy-os/i18n/messages'

export type BadgeTone = 'success' | 'warning' | 'danger' | 'neutral' | 'info' | 'accent'

type Entry = readonly [tone: BadgeTone, ar: string, en: string]

/**
 * Presentation-only labels for stored enum values. The values themselves are never
 * rewritten; anything not listed falls back to the raw value with a neutral tone.
 */
const DOMAINS = {
  accountStatus: {
    active: ['success', 'نشطة', 'Active'],
    suspended: ['warning', 'موقوفة', 'Suspended'],
  },
  courseStatus: {
    draft: ['neutral', 'مسودّة', 'Draft'],
    coming_soon: ['info', 'قريباً', 'Coming soon'],
    published: ['success', 'منشور', 'Published'],
    archived: ['neutral', 'مؤرشف', 'Archived'],
  },
  courseVisibility: {
    private: ['neutral', 'خاص', 'Private'],
    public: ['info', 'ظاهر', 'Public'],
  },
  courseLevel: {
    beginner: ['neutral', 'مبتدئ', 'Beginner'],
    intermediate: ['neutral', 'متوسط', 'Intermediate'],
    advanced: ['neutral', 'متقدم', 'Advanced'],
  },
  lessonStatus: {
    draft: ['neutral', 'مسودّة', 'Draft'],
    published: ['success', 'منشور', 'Published'],
  },
  videoConfiguration: {
    unconfigured: ['warning', 'بلا فيديو', 'No video'],
    configured: ['info', 'فيديو مُعدّ', 'Video set'],
  },
  videoVerification: {
    unverified: ['warning', 'غير مُتحقَّق', 'Unverified'],
    verified: ['success', 'مُتحقَّق', 'Verified'],
    failed: ['danger', 'فشل التحقق', 'Verification failed'],
  },
  enrollmentStatus: {
    scheduled: ['info', 'مجدول', 'Scheduled'],
    active: ['success', 'نشط', 'Active'],
    revoked: ['neutral', 'ملغى', 'Revoked'],
  },
  enrollmentSource: {
    manual: ['neutral', 'يدوي', 'Manual'],
    purchase: ['neutral', 'شراء', 'Purchase'],
    gift: ['accent', 'هدية', 'Gift'],
    migration: ['neutral', 'ترحيل', 'Migration'],
  },
  orderStatus: {
    pending: ['warning', 'قيد الانتظار', 'Pending'],
    confirmed: ['success', 'مؤكد', 'Confirmed'],
    cancelled: ['neutral', 'ملغى', 'Cancelled'],
    expired: ['neutral', 'منتهي', 'Expired'],
  },
  paymentStatus: {
    unpaid: ['neutral', 'غير مدفوع', 'Unpaid'],
    processing: ['info', 'قيد المعالجة', 'Processing'],
    paid: ['success', 'مدفوع', 'Paid'],
    failed: ['danger', 'فشل', 'Failed'],
    refunded: ['neutral', 'مُسترد', 'Refunded'],
    partially_refunded: ['warning', 'مُسترد جزئياً', 'Partially refunded'],
  },
  fulfillmentStatus: {
    unfulfilled: ['neutral', 'لم يُنفَّذ', 'Unfulfilled'],
    pending: ['warning', 'قيد التنفيذ', 'Pending'],
    fulfilled: ['success', 'مُنفَّذ', 'Fulfilled'],
    failed: ['danger', 'فشل التنفيذ', 'Failed'],
  },
  paymentRecordStatus: {
    initiated: ['neutral', 'بدأت', 'Initiated'],
    succeeded: ['success', 'نجحت', 'Succeeded'],
    failed: ['danger', 'فشلت', 'Failed'],
    cancelled: ['neutral', 'أُلغيت', 'Cancelled'],
  },
  paymentVerification: {
    unverified: ['warning', 'غير مُتحقَّق', 'Unverified'],
    verified: ['success', 'مُتحقَّق', 'Verified'],
    failed: ['danger', 'فشل التحقق', 'Failed'],
  },
  refundStatus: {
    requested: ['warning', 'مطلوب', 'Requested'],
    approved: ['info', 'معتمد', 'Approved'],
    submitted: ['info', 'مُرسل للمزوّد', 'Submitted'],
    confirmed: ['success', 'مؤكد', 'Confirmed'],
    failed: ['danger', 'فشل', 'Failed'],
    rejected: ['neutral', 'مرفوض', 'Rejected'],
  },
  giftVoucherStatus: {
    pending_payment: ['neutral', 'بانتظار الدفع', 'Awaiting payment'],
    issued: ['info', 'صادرة', 'Issued'],
    redeemed: ['success', 'مُستخدمة', 'Redeemed'],
    awaiting_scheduling: ['warning', 'بانتظار الجدولة', 'Awaiting scheduling'],
    fulfilled: ['success', 'مُنجزة', 'Fulfilled'],
    expired: ['neutral', 'منتهية', 'Expired'],
    revoked: ['danger', 'ملغاة', 'Revoked'],
    cancelled: ['neutral', 'أُلغي الطلب', 'Cancelled'],
  },
  giftProductStatus: {
    draft: ['neutral', 'مسودّة', 'Draft'],
    published: ['success', 'منشور', 'Published'],
    archived: ['neutral', 'مؤرشف', 'Archived'],
  },
  giftType: {
    private_lesson: ['accent', 'درس خاص', 'Private lesson'],
    studio_course: ['accent', 'كورس في الاستوديو', 'Studio course'],
    online_course: ['accent', 'كورس أونلاين', 'Online course'],
  },
  giftFulfillmentMode: {
    digital_course: ['neutral', 'وصول رقمي تلقائي', 'Automatic digital access'],
    manual_private: ['neutral', 'تنسيق يدوي — درس خاص', 'Manual — private lesson'],
    manual_studio: ['neutral', 'تنسيق يدوي — استوديو', 'Manual — studio'],
  },
  coordinationStatus: {
    pending: ['neutral', 'بانتظار التنسيق', 'Pending'],
    coordinating: ['info', 'جاري التنسيق', 'Coordinating'],
    scheduled: ['success', 'تمت الجدولة', 'Scheduled'],
  },
  notificationStatus: {
    queued: ['neutral', 'في الانتظار', 'Queued'],
    processing: ['info', 'قيد الإرسال', 'Sending'],
    sent: ['success', 'أُرسلت', 'Sent'],
    failed: ['danger', 'فشل الإرسال', 'Failed'],
    not_configured: ['warning', 'البريد غير مُعدّ', 'Email not configured'],
  },
  notificationType: {
    email_verify: ['neutral', 'تأكيد البريد', 'Email verification'],
    password_reset: ['neutral', 'إعادة تعيين كلمة المرور', 'Password reset'],
    order_confirmation: ['neutral', 'تأكيد طلب', 'Order confirmation'],
    course_access_granted: ['neutral', 'منح وصول لكورس', 'Course access granted'],
    gift_purchase_confirmation: ['neutral', 'تأكيد شراء هدية', 'Gift purchase confirmation'],
    gift_delivery: ['neutral', 'تسليم هدية', 'Gift delivery'],
    gift_redemption_confirmation: ['neutral', 'تأكيد استخدام هدية', 'Gift redemption confirmation'],
    admin_alert: ['neutral', 'تنبيه إداري', 'Admin alert'],
    private_lesson_request_received: ['neutral', 'استلام طلب درس خاص', 'Private lesson received'],
    private_lesson_request_approved: ['success', 'موافقة درس خاص', 'Private lesson approved'],
    private_lesson_request_rejected: ['warning', 'رفض درس خاص', 'Private lesson rejected'],
    payment_confirmation: ['success', 'تأكيد دفع', 'Payment confirmation'],
    invoice_email: ['neutral', 'فاتورة', 'Invoice email'],
  },
  integrationState: {
    not_configured: ['warning', 'غير مُعدّ', 'Not configured'],
    configured: ['info', 'مُعدّ — لم يُختبر', 'Configured — not tested'],
    local_validated: ['neutral', 'محلي فقط', 'Local only'],
    externally_verified: ['success', 'مُتحقَّق', 'Verified'],
    unavailable: ['danger', 'غير متاح', 'Unavailable'],
    failed: ['danger', 'فشل', 'Failed'],
  },
  progressStatus: {
    not_started: ['neutral', 'لم يبدأ', 'Not started'],
    in_progress: ['info', 'قيد التعلّم', 'In progress'],
    completed: ['success', 'مكتمل', 'Completed'],
  },
  adminRole: {
    owner: ['accent', 'المالكة', 'Owner'],
    admin: ['neutral', 'مسؤول', 'Administrator'],
  },
  actorType: {
    admin: ['neutral', 'مسؤول', 'Administrator'],
    student: ['neutral', 'طالبة', 'Student'],
    system: ['neutral', 'النظام', 'System'],
  },
  auditSubject: {
    user: ['neutral', 'مسؤول', 'Administrator'],
    student: ['neutral', 'طالبة', 'Student'],
    course: ['neutral', 'كورس', 'Course'],
    lesson: ['neutral', 'درس', 'Lesson'],
    enrollment: ['neutral', 'صلاحية وصول', 'Access'],
    order: ['neutral', 'طلب', 'Order'],
    payment: ['neutral', 'دفعة', 'Payment'],
    gift_voucher: ['neutral', 'قسيمة هدية', 'Gift voucher'],
    gift_product: ['neutral', 'منتج هدية', 'Gift product'],
    private_lesson_request: ['neutral', 'طلب درس خاص', 'Private lesson request'],
    registration_request: ['neutral', 'طلب تسجيل', 'Registration request'],
  },
  auditEvent: {
    admin_created: ['neutral', 'إنشاء حساب مسؤول', 'Administrator created'],
    admin_role_changed: ['warning', 'تغيير دور مسؤول', 'Administrator role changed'],
    student_registered: ['neutral', 'تسجيل طالبة جديدة', 'Student registered'],
    student_suspended: ['warning', 'إيقاف حساب طالبة', 'Student suspended'],
    student_reactivated: ['neutral', 'إعادة تفعيل حساب طالبة', 'Student reactivated'],
    student_password_changed: ['neutral', 'تغيير كلمة مرور طالبة', 'Student password changed'],
    student_login: ['neutral', 'دخول طالبة', 'Student signed in'],
    student_logout: ['neutral', 'خروج طالبة', 'Student signed out'],
    oauth_login: ['neutral', 'دخول عبر Google', 'Google sign-in'],
    course_created: ['neutral', 'إنشاء كورس', 'Course created'],
    course_published: ['success', 'نشر كورس', 'Course published'],
    course_archived: ['neutral', 'أرشفة كورس', 'Course archived'],
    course_price_changed: ['warning', 'تعديل سعر كورس', 'Course price changed'],
    course_access_policy_changed: ['warning', 'تعديل مدة الوصول لكورس', 'Course access policy changed'],
    lesson_published: ['success', 'نشر درس', 'Lesson published'],
    lesson_video_reference_changed: ['neutral', 'تغيير فيديو درس', 'Lesson video changed'],
    lesson_video_metadata_synced: ['neutral', 'مزامنة بيانات فيديو', 'Video metadata synced'],
    enrollment_granted: ['success', 'منح وصول', 'Access granted'],
    enrollment_extended: ['neutral', 'تمديد وصول', 'Access extended'],
    enrollment_revoked: ['warning', 'إلغاء وصول', 'Access revoked'],
    enrollment_reactivated: ['neutral', 'إعادة تفعيل وصول', 'Access reactivated'],
    order_created: ['neutral', 'إنشاء طلب', 'Order created'],
    order_cancelled: ['neutral', 'إلغاء طلب', 'Order cancelled'],
    order_expired: ['neutral', 'انتهاء طلب', 'Order expired'],
    payment_state_changed: ['neutral', 'تغيّر حالة دفعة', 'Payment state changed'],
    payment_verified: ['success', 'تحقق من دفعة', 'Payment verified'],
    fulfillment_completed: ['success', 'اكتمال تنفيذ طلب', 'Fulfillment completed'],
    refund_requested: ['warning', 'طلب استرداد', 'Refund requested'],
    refund_confirmed: ['neutral', 'تأكيد استرداد', 'Refund confirmed'],
    academy_settings_updated: ['neutral', 'تحديث إعدادات الأكاديمية', 'Academy settings updated'],
    gift_product_created: ['neutral', 'إنشاء منتج هدية', 'Gift product created'],
    gift_product_updated: ['neutral', 'تعديل منتج هدية', 'Gift product updated'],
    gift_voucher_issued: ['neutral', 'إصدار قسيمة هدية', 'Gift voucher issued'],
    gift_voucher_redeemed: ['success', 'استخدام قسيمة هدية', 'Gift voucher redeemed'],
    gift_voucher_revoked: ['warning', 'إلغاء قسيمة هدية', 'Gift voucher revoked'],
    gift_manual_fulfillment_started: ['neutral', 'بدء تنسيق هدية', 'Gift coordination started'],
    gift_manual_fulfillment_completed: ['success', 'إتمام خدمة هدية', 'Gift service completed'],
    notification_retry_requested: ['neutral', 'إعادة محاولة إرسال', 'Email retry requested'],
    private_lesson_request_created: ['neutral', 'طلب درس خاص جديد', 'Private lesson request created'],
    private_lesson_request_review_started: ['info', 'بدء مراجعة طلب', 'Request review started'],
    private_lesson_request_contacted: ['info', 'تواصل مع صاحبة الطلب', 'Request contact logged'],
    private_lesson_request_status_changed: ['neutral', 'تغيير حالة طلب', 'Request status changed'],
    private_lesson_request_approved: ['success', 'قبول طلب درس خاص', 'Private lesson request approved'],
    private_lesson_request_rejected: ['warning', 'رفض طلب درس خاص', 'Private lesson request rejected'],
    private_lesson_request_internal_notes_updated: ['neutral', 'تحديث ملاحظات داخلية', 'Internal notes updated'],
    private_lesson_request_agreement_updated: ['neutral', 'تحديث تفاصيل الاتفاق', 'Agreement details updated'],
    private_lesson_request_approval_amended: ['neutral', 'تعديل قبول درس خاص', 'Private lesson approval updated'],
    registration_request_created: ['neutral', 'طلب تسجيل جديد', 'Registration request created'],
    registration_request_internal_notes_updated: ['neutral', 'تحديث ملاحظات طلب تسجيل', 'Registration notes updated'],
    registration_request_status_changed: ['neutral', 'تغيير حالة طلب تسجيل', 'Registration status changed'],
    registration_request_approved: ['success', 'قبول طلب تسجيل', 'Registration request approved'],
    registration_request_rejected: ['warning', 'رفض طلب تسجيل', 'Registration request rejected'],
  },
  privateLessonRequestStatus: {
    new: ['info', 'جديد', 'New'],
    under_review: ['warning', 'قيد المراجعة', 'Under review'],
    contacted: ['accent', 'تم التواصل', 'Contacted'],
    approved: ['success', 'مقبول', 'Approved'],
    payment_pending: ['warning', 'بانتظار الدفع', 'Payment pending'],
    paid: ['success', 'مدفوع', 'Paid'],
    rejected: ['danger', 'مرفوض', 'Rejected'],
    expired: ['neutral', 'منتهي', 'Expired'],
    cancelled: ['neutral', 'ملغى', 'Cancelled'],
  },
  serviceOfferingStatus: {
    draft: ['neutral', 'مسودة', 'Draft'],
    published: ['success', 'منشور', 'Published'],
    archived: ['neutral', 'مؤرشف', 'Archived'],
  },
  registrationRequestStatus: {
    new: ['info', 'جديد', 'New'],
    under_review: ['warning', 'قيد المراجعة', 'Under review'],
    accepted: ['success', 'مقبول', 'Accepted'],
    payment_pending: ['warning', 'بانتظار الدفع', 'Payment pending'],
    paid: ['success', 'مدفوع', 'Paid'],
    completed: ['success', 'مكتمل', 'Completed'],
    rejected: ['danger', 'مرفوض', 'Rejected'],
  },
} satisfies Record<string, Record<string, Entry>>

export type StatusDomain = keyof typeof DOMAINS

export type StatusLabel = { label: string; tone: BadgeTone }

export function statusLabel(domain: StatusDomain, value: string | null | undefined, locale: OsLocale): StatusLabel {
  if (!value) return { label: '—', tone: 'neutral' }
  const entry = (DOMAINS[domain] as Record<string, Entry>)[value]
  if (!entry) return { label: value, tone: 'neutral' }
  return { tone: entry[0], label: locale === 'ar' ? entry[1] : entry[2] }
}

export function statusOptions(domain: StatusDomain, locale: OsLocale): { value: string; label: string }[] {
  return Object.entries(DOMAINS[domain] as Record<string, Entry>).map(([value, entry]) => ({
    value,
    label: locale === 'ar' ? entry[1] : entry[2],
  }))
}
