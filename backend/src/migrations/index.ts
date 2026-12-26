import * as migration_20261128_160000_phase03_identity_foundation from './20261128_160000_phase03_identity_foundation';
import * as migration_20261128_164322_phase04_catalog from './20261128_164322_phase04_catalog';
import * as migration_20261128_165341_phase05_enrollments from './20261128_165341_phase05_enrollments';
import * as migration_20261128_170500_phase06_bunny_lessons from './20261128_170500_phase06_bunny_lessons';
import * as migration_20261128_171159_phase07_commerce from './20261128_171159_phase07_commerce';
import * as migration_20261128_193928_phase10_learning_progress from './20261128_193928_phase10_learning_progress';
import * as migration_20261128_195923_phase11_gift_commerce from './20261128_195923_phase11_gift_commerce';
import * as migration_20261128_230000_phase12b_production_foundation from './20261128_230000_phase12b_production_foundation';
import * as migration_20261129_120000_phase115_transactional_hardening from './20261129_120000_phase115_transactional_hardening';
import * as migration_20261203_195500_phase13a_enrollment_expired_enum from './20261203_195500_phase13a_enrollment_expired_enum';
import * as migration_20261203_200000_phase13_database_integrity from './20261203_200000_phase13_database_integrity';
import * as migration_20261211_233104_phase2c_private_lessons from './20261211_233104_phase2c_private_lessons';
import * as migration_20261212_020000_phase2d_resend_email from './20261212_020000_phase2d_resend_email';
import * as migration_20261212_120000_phase2f_commerce_invoices from './20261212_120000_phase2f_commerce_invoices';
import * as migration_20261213_194500_student_avatar_url from './20261213_194500_student_avatar_url';
import * as migration_20261215_120000_gift_delivery_pipeline from './20261215_120000_gift_delivery_pipeline';
import * as migration_20261215_163000_promo_checkout from './20261215_163000_promo_checkout';
import * as migration_20261216_210000_promo_fixed_final_price from './20261216_210000_promo_fixed_final_price';
import * as migration_20261217_190000_gift_delivery_channel from './20261217_190000_gift_delivery_channel';
import * as migration_20261220_190000_guest_gift_checkout from './20261220_190000_guest_gift_checkout';
import * as migration_20261224_100000_unified_registration from './20261224_100000_unified_registration';
import * as migration_20261224_110000_registration_collection_tables from './20261224_110000_registration_collection_tables';
import * as migration_20261224_120000_latino5vip_99_percent from './20261224_120000_latino5vip_99_percent';
import * as migration_20261225_100000_registration_payment_link_tokens from './20261225_100000_registration_payment_link_tokens';
import * as migration_20261226_170000_payment_merchant_verified_enum from './20261226_170000_payment_merchant_verified_enum';
import * as migration_20261226_200000_hyp_return_evidence from './20261226_200000_hyp_return_evidence';

export const migrations = [
  {
    up: migration_20261128_160000_phase03_identity_foundation.up,
    down: migration_20261128_160000_phase03_identity_foundation.down,
    name: '20261128_160000_phase03_identity_foundation',
  },
  {
    up: migration_20261128_164322_phase04_catalog.up,
    down: migration_20261128_164322_phase04_catalog.down,
    name: '20261128_164322_phase04_catalog',
  },
  {
    up: migration_20261128_165341_phase05_enrollments.up,
    down: migration_20261128_165341_phase05_enrollments.down,
    name: '20261128_165341_phase05_enrollments',
  },
  {
    up: migration_20261128_170500_phase06_bunny_lessons.up,
    down: migration_20261128_170500_phase06_bunny_lessons.down,
    name: '20261128_170500_phase06_bunny_lessons',
  },
  {
    up: migration_20261128_171159_phase07_commerce.up,
    down: migration_20261128_171159_phase07_commerce.down,
    name: '20261128_171159_phase07_commerce',
  },
  {
    up: migration_20261128_193928_phase10_learning_progress.up,
    down: migration_20261128_193928_phase10_learning_progress.down,
    name: '20261128_193928_phase10_learning_progress',
  },
  {
    up: migration_20261128_195923_phase11_gift_commerce.up,
    down: migration_20261128_195923_phase11_gift_commerce.down,
    name: '20261128_195923_phase11_gift_commerce',
  },
  {
    up: migration_20261128_230000_phase12b_production_foundation.up,
    down: migration_20261128_230000_phase12b_production_foundation.down,
    name: '20261128_230000_phase12b_production_foundation',
  },
  {
    up: migration_20261129_120000_phase115_transactional_hardening.up,
    down: migration_20261129_120000_phase115_transactional_hardening.down,
    name: '20261129_120000_phase115_transactional_hardening',
  },
  {
    up: migration_20261203_195500_phase13a_enrollment_expired_enum.up,
    down: migration_20261203_195500_phase13a_enrollment_expired_enum.down,
    name: '20261203_195500_phase13a_enrollment_expired_enum',
  },
  {
    up: migration_20261203_200000_phase13_database_integrity.up,
    down: migration_20261203_200000_phase13_database_integrity.down,
    name: '20261203_200000_phase13_database_integrity',
  },
  {
    up: migration_20261211_233104_phase2c_private_lessons.up,
    down: migration_20261211_233104_phase2c_private_lessons.down,
    name: '20261211_233104_phase2c_private_lessons'
  },
  {
    up: migration_20261212_020000_phase2d_resend_email.up,
    down: migration_20261212_020000_phase2d_resend_email.down,
    name: '20261212_020000_phase2d_resend_email',
  },
  {
    up: migration_20261212_120000_phase2f_commerce_invoices.up,
    down: migration_20261212_120000_phase2f_commerce_invoices.down,
    name: '20261212_120000_phase2f_commerce_invoices',
  },
  {
    up: migration_20261213_194500_student_avatar_url.up,
    down: migration_20261213_194500_student_avatar_url.down,
    name: '20261213_194500_student_avatar_url',
  },
  {
    up: migration_20261215_120000_gift_delivery_pipeline.up,
    down: migration_20261215_120000_gift_delivery_pipeline.down,
    name: '20261215_120000_gift_delivery_pipeline',
  },
  {
    up: migration_20261215_163000_promo_checkout.up,
    down: migration_20261215_163000_promo_checkout.down,
    name: '20261215_163000_promo_checkout',
  },
  {
    up: migration_20261216_210000_promo_fixed_final_price.up,
    down: migration_20261216_210000_promo_fixed_final_price.down,
    name: '20261216_210000_promo_fixed_final_price',
  },
  {
    up: migration_20261217_190000_gift_delivery_channel.up,
    down: migration_20261217_190000_gift_delivery_channel.down,
    name: '20261217_190000_gift_delivery_channel',
  },
  {
    up: migration_20261220_190000_guest_gift_checkout.up,
    down: migration_20261220_190000_guest_gift_checkout.down,
    name: '20261220_190000_guest_gift_checkout',
  },
  {
    up: migration_20261224_100000_unified_registration.up,
    down: migration_20261224_100000_unified_registration.down,
    name: '20261224_100000_unified_registration',
  },
  {
    up: migration_20261224_110000_registration_collection_tables.up,
    down: migration_20261224_110000_registration_collection_tables.down,
    name: '20261224_110000_registration_collection_tables',
  },
  {
    up: migration_20261224_120000_latino5vip_99_percent.up,
    down: migration_20261224_120000_latino5vip_99_percent.down,
    name: '20261224_120000_latino5vip_99_percent',
  },
  {
    up: migration_20261225_100000_registration_payment_link_tokens.up,
    down: migration_20261225_100000_registration_payment_link_tokens.down,
    name: '20261225_100000_registration_payment_link_tokens',
  },
  {
    up: migration_20261226_170000_payment_merchant_verified_enum.up,
    down: migration_20261226_170000_payment_merchant_verified_enum.down,
    name: '20261226_170000_payment_merchant_verified_enum',
  },
  {
    up: migration_20261226_200000_hyp_return_evidence.up,
    down: migration_20261226_200000_hyp_return_evidence.down,
    name: '20261226_200000_hyp_return_evidence',
  },
];
