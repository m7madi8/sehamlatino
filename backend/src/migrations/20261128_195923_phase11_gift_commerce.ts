import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_gift_products_pricing_currency" AS ENUM('ILS', 'USD', 'EUR');
  CREATE TYPE "public"."enum_gift_products_gift_type" AS ENUM('private_lesson', 'studio_course', 'online_course');
  CREATE TYPE "public"."enum_gift_products_fulfillment_mode" AS ENUM('digital_course', 'manual_private', 'manual_studio');
  CREATE TYPE "public"."enum_gift_products_status" AS ENUM('draft', 'published', 'archived');
  CREATE TYPE "public"."enum_gift_vouchers_status" AS ENUM('pending_payment', 'issued', 'redeemed', 'awaiting_scheduling', 'fulfilled', 'expired', 'revoked', 'cancelled');
  CREATE TYPE "public"."enum_gift_vouchers_fulfillment_mode" AS ENUM('digital_course', 'manual_private', 'manual_studio');
  CREATE TYPE "public"."enum_notification_outbox_notification_type" AS ENUM('email_verify', 'password_reset', 'order_confirmation', 'course_access_granted', 'gift_purchase_confirmation', 'gift_delivery', 'gift_redemption_confirmation', 'admin_alert');
  CREATE TYPE "public"."enum_notification_outbox_locale" AS ENUM('ar', 'en');
  CREATE TYPE "public"."enum_notification_outbox_status" AS ENUM('queued', 'sent', 'failed', 'not_configured');
  ALTER TYPE "public"."enum_orders_items_product_type" ADD VALUE 'gift_product';
  CREATE TABLE "gift_products_pricing" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"currency" "enum_gift_products_pricing_currency" NOT NULL,
  	"amount_minor" numeric NOT NULL,
  	"purchasable" boolean DEFAULT false
  );
  
  CREATE TABLE "gift_products" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"slug" varchar NOT NULL,
  	"gift_type" "enum_gift_products_gift_type" NOT NULL,
  	"related_course_id" integer,
  	"cover_image_id" integer,
  	"availability_commercial_ready" boolean DEFAULT false,
  	"availability_public_listing" boolean DEFAULT true,
  	"fulfillment_mode" "enum_gift_products_fulfillment_mode" NOT NULL,
  	"redemption_policy" varchar,
  	"expiration_policy" varchar,
  	"status" "enum_gift_products_status" DEFAULT 'draft' NOT NULL,
  	"sort_order" numeric DEFAULT 10,
  	"modal_program_value" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "gift_products_locales" (
  	"title" varchar NOT NULL,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "gift_vouchers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"gift_product_id" integer NOT NULL,
  	"related_order_id" integer,
  	"purchaser_id" integer,
  	"recipient_name" varchar,
  	"recipient_email" varchar,
  	"gift_message" varchar,
  	"code_hash" varchar NOT NULL,
  	"code_suffix" varchar NOT NULL,
  	"status" "enum_gift_vouchers_status" DEFAULT 'pending_payment' NOT NULL,
  	"issued_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone,
  	"redeemed_at" timestamp(3) with time zone,
  	"redeemed_by_id" integer,
  	"fulfillment_mode" "enum_gift_vouchers_fulfillment_mode" NOT NULL,
  	"fulfilled_at" timestamp(3) with time zone,
  	"revoked_at" timestamp(3) with time zone,
  	"revocation_reason" varchar,
  	"scheduling_notes" varchar,
  	"commercial_snapshot" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "notification_outbox" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"event_reference" varchar NOT NULL,
  	"notification_type" "enum_notification_outbox_notification_type" NOT NULL,
  	"recipient" varchar NOT NULL,
  	"locale" "enum_notification_outbox_locale" DEFAULT 'ar' NOT NULL,
  	"status" "enum_notification_outbox_status" DEFAULT 'queued' NOT NULL,
  	"attempt_count" numeric DEFAULT 0,
  	"next_attempt_at" timestamp(3) with time zone,
  	"provider_reference" varchar,
  	"sent_at" timestamp(3) with time zone,
  	"failure_reason" varchar,
  	"payload_summary" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "orders_items" ALTER COLUMN "course_id" DROP NOT NULL;
  ALTER TABLE "orders_items" ADD COLUMN "gift_product_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "gift_products_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "gift_vouchers_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "notification_outbox_id" integer;
  ALTER TABLE "gift_products_pricing" ADD CONSTRAINT "gift_products_pricing_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."gift_products"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "gift_products" ADD CONSTRAINT "gift_products_related_course_id_courses_id_fk" FOREIGN KEY ("related_course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gift_products" ADD CONSTRAINT "gift_products_cover_image_id_media_id_fk" FOREIGN KEY ("cover_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gift_products_locales" ADD CONSTRAINT "gift_products_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."gift_products"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "gift_vouchers" ADD CONSTRAINT "gift_vouchers_gift_product_id_gift_products_id_fk" FOREIGN KEY ("gift_product_id") REFERENCES "public"."gift_products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gift_vouchers" ADD CONSTRAINT "gift_vouchers_related_order_id_orders_id_fk" FOREIGN KEY ("related_order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gift_vouchers" ADD CONSTRAINT "gift_vouchers_purchaser_id_students_id_fk" FOREIGN KEY ("purchaser_id") REFERENCES "public"."students"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gift_vouchers" ADD CONSTRAINT "gift_vouchers_redeemed_by_id_students_id_fk" FOREIGN KEY ("redeemed_by_id") REFERENCES "public"."students"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "gift_products_pricing_order_idx" ON "gift_products_pricing" USING btree ("_order");
  CREATE INDEX "gift_products_pricing_parent_id_idx" ON "gift_products_pricing" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "gift_products_slug_idx" ON "gift_products" USING btree ("slug");
  CREATE INDEX "gift_products_gift_type_idx" ON "gift_products" USING btree ("gift_type");
  CREATE INDEX "gift_products_related_course_idx" ON "gift_products" USING btree ("related_course_id");
  CREATE INDEX "gift_products_cover_image_idx" ON "gift_products" USING btree ("cover_image_id");
  CREATE INDEX "gift_products_status_idx" ON "gift_products" USING btree ("status");
  CREATE INDEX "gift_products_sort_order_idx" ON "gift_products" USING btree ("sort_order");
  CREATE INDEX "gift_products_updated_at_idx" ON "gift_products" USING btree ("updated_at");
  CREATE INDEX "gift_products_created_at_idx" ON "gift_products" USING btree ("created_at");
  CREATE UNIQUE INDEX "gift_products_locales_locale_parent_id_unique" ON "gift_products_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "gift_products_locales_parent_id_idx" ON "gift_products_locales" USING btree ("_parent_id");
  CREATE INDEX "gift_vouchers_gift_product_idx" ON "gift_vouchers" USING btree ("gift_product_id");
  CREATE INDEX "gift_vouchers_related_order_idx" ON "gift_vouchers" USING btree ("related_order_id");
  CREATE INDEX "gift_vouchers_purchaser_idx" ON "gift_vouchers" USING btree ("purchaser_id");
  CREATE INDEX "gift_vouchers_recipient_email_idx" ON "gift_vouchers" USING btree ("recipient_email");
  CREATE INDEX "gift_vouchers_status_idx" ON "gift_vouchers" USING btree ("status");
  CREATE INDEX "gift_vouchers_issued_at_idx" ON "gift_vouchers" USING btree ("issued_at");
  CREATE INDEX "gift_vouchers_expires_at_idx" ON "gift_vouchers" USING btree ("expires_at");
  CREATE INDEX "gift_vouchers_redeemed_by_idx" ON "gift_vouchers" USING btree ("redeemed_by_id");
  CREATE INDEX "gift_vouchers_updated_at_idx" ON "gift_vouchers" USING btree ("updated_at");
  CREATE INDEX "gift_vouchers_created_at_idx" ON "gift_vouchers" USING btree ("created_at");
  CREATE UNIQUE INDEX "codeHash_idx" ON "gift_vouchers" USING btree ("code_hash");
  CREATE INDEX "status_expiresAt_idx" ON "gift_vouchers" USING btree ("status","expires_at");
  CREATE INDEX "notification_outbox_event_reference_idx" ON "notification_outbox" USING btree ("event_reference");
  CREATE INDEX "notification_outbox_notification_type_idx" ON "notification_outbox" USING btree ("notification_type");
  CREATE INDEX "notification_outbox_recipient_idx" ON "notification_outbox" USING btree ("recipient");
  CREATE INDEX "notification_outbox_status_idx" ON "notification_outbox" USING btree ("status");
  CREATE INDEX "notification_outbox_updated_at_idx" ON "notification_outbox" USING btree ("updated_at");
  CREATE INDEX "notification_outbox_created_at_idx" ON "notification_outbox" USING btree ("created_at");
  CREATE UNIQUE INDEX "eventReference_idx" ON "notification_outbox" USING btree ("event_reference");
  ALTER TABLE "orders_items" ADD CONSTRAINT "orders_items_gift_product_id_gift_products_id_fk" FOREIGN KEY ("gift_product_id") REFERENCES "public"."gift_products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_gift_products_fk" FOREIGN KEY ("gift_products_id") REFERENCES "public"."gift_products"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_gift_vouchers_fk" FOREIGN KEY ("gift_vouchers_id") REFERENCES "public"."gift_vouchers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_notification_outbox_fk" FOREIGN KEY ("notification_outbox_id") REFERENCES "public"."notification_outbox"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "orders_items_gift_product_idx" ON "orders_items" USING btree ("gift_product_id");
  CREATE INDEX "payload_locked_documents_rels_gift_products_id_idx" ON "payload_locked_documents_rels" USING btree ("gift_products_id");
  CREATE INDEX "payload_locked_documents_rels_gift_vouchers_id_idx" ON "payload_locked_documents_rels" USING btree ("gift_vouchers_id");
  CREATE INDEX "payload_locked_documents_rels_notification_outbox_id_idx" ON "payload_locked_documents_rels" USING btree ("notification_outbox_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "gift_products_pricing" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "gift_products" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "gift_products_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "gift_vouchers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "notification_outbox" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "gift_products_pricing" CASCADE;
  DROP TABLE "gift_products" CASCADE;
  DROP TABLE "gift_products_locales" CASCADE;
  DROP TABLE "gift_vouchers" CASCADE;
  DROP TABLE "notification_outbox" CASCADE;
  ALTER TABLE "orders_items" DROP CONSTRAINT "orders_items_gift_product_id_gift_products_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_gift_products_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_gift_vouchers_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_notification_outbox_fk";
  
  ALTER TABLE "orders_items" ALTER COLUMN "product_type" SET DATA TYPE text;
  DROP TYPE "public"."enum_orders_items_product_type";
  CREATE TYPE "public"."enum_orders_items_product_type" AS ENUM('online_course');
  ALTER TABLE "orders_items" ALTER COLUMN "product_type" SET DATA TYPE "public"."enum_orders_items_product_type" USING "product_type"::"public"."enum_orders_items_product_type";
  DROP INDEX "orders_items_gift_product_idx";
  DROP INDEX "payload_locked_documents_rels_gift_products_id_idx";
  DROP INDEX "payload_locked_documents_rels_gift_vouchers_id_idx";
  DROP INDEX "payload_locked_documents_rels_notification_outbox_id_idx";
  ALTER TABLE "orders_items" ALTER COLUMN "course_id" SET NOT NULL;
  ALTER TABLE "orders_items" DROP COLUMN "gift_product_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "gift_products_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "gift_vouchers_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "notification_outbox_id";
  DROP TYPE "public"."enum_gift_products_pricing_currency";
  DROP TYPE "public"."enum_gift_products_gift_type";
  DROP TYPE "public"."enum_gift_products_fulfillment_mode";
  DROP TYPE "public"."enum_gift_products_status";
  DROP TYPE "public"."enum_gift_vouchers_status";
  DROP TYPE "public"."enum_gift_vouchers_fulfillment_mode";
  DROP TYPE "public"."enum_notification_outbox_notification_type";
  DROP TYPE "public"."enum_notification_outbox_locale";
  DROP TYPE "public"."enum_notification_outbox_status";`)
}
