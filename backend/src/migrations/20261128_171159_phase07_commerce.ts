import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  const createEnum = (name: string, labels: string) =>
    db.execute(
      sql.raw(
        `DO $$ BEGIN CREATE TYPE "public"."${name}" AS ENUM(${labels}); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      ),
    )
  await createEnum('enum_orders_items_product_type', `'online_course'`)
  await createEnum('enum_orders_items_currency', `'ILS', 'USD', 'EUR'`)
  await createEnum(
    'enum_orders_items_access_policy_snapshot_kind',
    `'calendar_months', 'fixed_days', 'lifetime'`,
  )
  await createEnum('enum_orders_order_status', `'pending', 'confirmed', 'cancelled', 'expired'`)
  await createEnum(
    'enum_orders_payment_status',
    `'unpaid', 'processing', 'paid', 'failed', 'refunded', 'partially_refunded'`,
  )
  await createEnum(
    'enum_orders_fulfillment_status',
    `'unfulfilled', 'pending', 'fulfilled', 'failed'`,
  )
  await createEnum('enum_orders_currency', `'ILS', 'USD', 'EUR'`)
  await createEnum('enum_payments_currency', `'ILS', 'USD', 'EUR'`)
  await createEnum('enum_payments_status', `'initiated', 'succeeded', 'failed', 'cancelled'`)
  await createEnum('enum_payments_verification_status', `'unverified', 'verified', 'failed'`)
  await createEnum('enum_refunds_currency', `'ILS', 'USD', 'EUR'`)
  await createEnum(
    'enum_refunds_status',
    `'requested', 'approved', 'submitted', 'confirmed', 'failed', 'rejected'`,
  )
  await db.execute(
    sql`DO $$ BEGIN ALTER TYPE "public"."enum_security_audit_logs_subject_type" ADD VALUE IF NOT EXISTS 'order'; EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  )
  await db.execute(
    sql`DO $$ BEGIN ALTER TYPE "public"."enum_security_audit_logs_subject_type" ADD VALUE IF NOT EXISTS 'payment'; EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  )

  await db.execute(sql`
  CREATE TABLE IF NOT EXISTS "orders_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"course_id" integer NOT NULL,
  	"product_type" "enum_orders_items_product_type" NOT NULL,
  	"title_snapshot" varchar NOT NULL,
  	"slug_snapshot" varchar NOT NULL,
  	"quantity" numeric DEFAULT 1 NOT NULL,
  	"unit_price_minor" numeric NOT NULL,
  	"currency" "enum_orders_items_currency" NOT NULL,
  	"line_total_minor" numeric NOT NULL,
  	"access_policy_snapshot_kind" "enum_orders_items_access_policy_snapshot_kind",
  	"access_policy_snapshot_value" numeric,
  	"access_policy_snapshot_course_id" numeric,
  	"access_policy_snapshot_course_slug" varchar,
  	"access_policy_snapshot_snapshotted_at" timestamp(3) with time zone
  );
  
  CREATE TABLE IF NOT EXISTS "orders" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order_reference" varchar NOT NULL,
  	"student_id" integer NOT NULL,
  	"order_status" "enum_orders_order_status" DEFAULT 'pending' NOT NULL,
  	"payment_status" "enum_orders_payment_status" DEFAULT 'unpaid' NOT NULL,
  	"fulfillment_status" "enum_orders_fulfillment_status" DEFAULT 'unfulfilled' NOT NULL,
  	"currency" "enum_orders_currency" NOT NULL,
  	"subtotal_minor" numeric NOT NULL,
  	"discount_minor" numeric DEFAULT 0 NOT NULL,
  	"tax_minor" numeric DEFAULT 0 NOT NULL,
  	"total_minor" numeric NOT NULL,
  	"pricing_snapshot" jsonb,
  	"customer_snapshot" jsonb,
  	"paid_at" timestamp(3) with time zone,
  	"cancelled_at" timestamp(3) with time zone,
  	"fulfilled_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE IF NOT EXISTS "payments" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order_id" integer NOT NULL,
  	"provider" varchar DEFAULT 'unconfigured' NOT NULL,
  	"provider_transaction_reference" varchar,
  	"provider_session_reference" varchar,
  	"currency" "enum_payments_currency" NOT NULL,
  	"amount_minor" numeric NOT NULL,
  	"status" "enum_payments_status" DEFAULT 'initiated' NOT NULL,
  	"verification_status" "enum_payments_verification_status" DEFAULT 'unverified' NOT NULL,
  	"verified_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE IF NOT EXISTS "refunds" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order_id" integer NOT NULL,
  	"payment_id" integer,
  	"amount_minor" numeric NOT NULL,
  	"currency" "enum_refunds_currency" NOT NULL,
  	"status" "enum_refunds_status" DEFAULT 'requested' NOT NULL,
  	"reason" varchar,
  	"requested_by_id" integer,
  	"approved_by_id" integer,
  	"provider_refund_reference" varchar,
  	"completed_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE IF NOT EXISTS "checkout_idempotency" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"student_id" integer NOT NULL,
  	"idempotency_key" varchar NOT NULL,
  	"request_fingerprint" varchar NOT NULL,
  	"order_id" integer NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "orders_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "payments_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "refunds_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "checkout_idempotency_id" integer;
  ALTER TABLE "orders_items" ADD CONSTRAINT "orders_items_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders_items" ADD CONSTRAINT "orders_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "refunds" ADD CONSTRAINT "refunds_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "refunds" ADD CONSTRAINT "refunds_requested_by_id_users_id_fk" FOREIGN KEY ("requested_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "refunds" ADD CONSTRAINT "refunds_approved_by_id_users_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "checkout_idempotency" ADD CONSTRAINT "checkout_idempotency_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "checkout_idempotency" ADD CONSTRAINT "checkout_idempotency_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "orders_items_order_idx" ON "orders_items" USING btree ("_order");
  CREATE INDEX "orders_items_parent_id_idx" ON "orders_items" USING btree ("_parent_id");
  CREATE INDEX "orders_items_course_idx" ON "orders_items" USING btree ("course_id");
  CREATE UNIQUE INDEX "orders_order_reference_idx" ON "orders" USING btree ("order_reference");
  CREATE INDEX "orders_student_idx" ON "orders" USING btree ("student_id");
  CREATE INDEX "orders_order_status_idx" ON "orders" USING btree ("order_status");
  CREATE INDEX "orders_payment_status_idx" ON "orders" USING btree ("payment_status");
  CREATE INDEX "orders_fulfillment_status_idx" ON "orders" USING btree ("fulfillment_status");
  CREATE INDEX "orders_updated_at_idx" ON "orders" USING btree ("updated_at");
  CREATE INDEX "orders_created_at_idx" ON "orders" USING btree ("created_at");
  CREATE INDEX "payments_order_idx" ON "payments" USING btree ("order_id");
  CREATE UNIQUE INDEX "payments_provider_transaction_reference_idx" ON "payments" USING btree ("provider_transaction_reference");
  CREATE INDEX "payments_provider_session_reference_idx" ON "payments" USING btree ("provider_session_reference");
  CREATE INDEX "payments_updated_at_idx" ON "payments" USING btree ("updated_at");
  CREATE INDEX "payments_created_at_idx" ON "payments" USING btree ("created_at");
  CREATE INDEX "refunds_order_idx" ON "refunds" USING btree ("order_id");
  CREATE INDEX "refunds_payment_idx" ON "refunds" USING btree ("payment_id");
  CREATE INDEX "refunds_requested_by_idx" ON "refunds" USING btree ("requested_by_id");
  CREATE INDEX "refunds_approved_by_idx" ON "refunds" USING btree ("approved_by_id");
  CREATE INDEX "refunds_updated_at_idx" ON "refunds" USING btree ("updated_at");
  CREATE INDEX "refunds_created_at_idx" ON "refunds" USING btree ("created_at");
  CREATE INDEX "checkout_idempotency_student_idx" ON "checkout_idempotency" USING btree ("student_id");
  CREATE INDEX "checkout_idempotency_idempotency_key_idx" ON "checkout_idempotency" USING btree ("idempotency_key");
  CREATE UNIQUE INDEX IF NOT EXISTS "checkout_idempotency_student_idempotency_key_idx" ON "checkout_idempotency" USING btree ("student_id", "idempotency_key");
  CREATE UNIQUE INDEX "checkout_idempotency_order_idx" ON "checkout_idempotency" USING btree ("order_id");
  CREATE INDEX "checkout_idempotency_updated_at_idx" ON "checkout_idempotency" USING btree ("updated_at");
  CREATE INDEX "checkout_idempotency_created_at_idx" ON "checkout_idempotency" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_orders_fk" FOREIGN KEY ("orders_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_payments_fk" FOREIGN KEY ("payments_id") REFERENCES "public"."payments"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_refunds_fk" FOREIGN KEY ("refunds_id") REFERENCES "public"."refunds"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_checkout_idempotency_fk" FOREIGN KEY ("checkout_idempotency_id") REFERENCES "public"."checkout_idempotency"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_orders_id_idx" ON "payload_locked_documents_rels" USING btree ("orders_id");
  CREATE INDEX "payload_locked_documents_rels_payments_id_idx" ON "payload_locked_documents_rels" USING btree ("payments_id");
  CREATE INDEX "payload_locked_documents_rels_refunds_id_idx" ON "payload_locked_documents_rels" USING btree ("refunds_id");
  CREATE INDEX "payload_locked_documents_rels_checkout_idempotency_id_idx" ON "payload_locked_documents_rels" USING btree ("checkout_idempotency_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "orders_items" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "orders" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payments" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "refunds" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "checkout_idempotency" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "orders_items" CASCADE;
  DROP TABLE "orders" CASCADE;
  DROP TABLE "payments" CASCADE;
  DROP TABLE "refunds" CASCADE;
  DROP TABLE "checkout_idempotency" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_orders_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_payments_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_refunds_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_checkout_idempotency_fk";
  
  ALTER TABLE "security_audit_logs" ALTER COLUMN "subject_type" SET DATA TYPE text;
  DROP TYPE "public"."enum_security_audit_logs_subject_type";
  CREATE TYPE "public"."enum_security_audit_logs_subject_type" AS ENUM('user', 'student', 'course', 'lesson', 'enrollment');
  ALTER TABLE "security_audit_logs" ALTER COLUMN "subject_type" SET DATA TYPE "public"."enum_security_audit_logs_subject_type" USING "subject_type"::"public"."enum_security_audit_logs_subject_type";
  DROP INDEX "payload_locked_documents_rels_orders_id_idx";
  DROP INDEX "payload_locked_documents_rels_payments_id_idx";
  DROP INDEX "payload_locked_documents_rels_refunds_id_idx";
  DROP INDEX "payload_locked_documents_rels_checkout_idempotency_id_idx";
  ALTER TABLE "lessons" DROP COLUMN "video_configuration_status";
  ALTER TABLE "lessons" DROP COLUMN "video_verification_status";
  ALTER TABLE "lessons" DROP COLUMN "video_verified_at";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "orders_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "payments_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "refunds_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "checkout_idempotency_id";
  DROP TYPE "public"."enum_lessons_video_configuration_status";
  DROP TYPE "public"."enum_lessons_video_verification_status";
  DROP TYPE "public"."enum_orders_items_product_type";
  DROP TYPE "public"."enum_orders_items_currency";
  DROP TYPE "public"."enum_orders_items_access_policy_snapshot_kind";
  DROP TYPE "public"."enum_orders_order_status";
  DROP TYPE "public"."enum_orders_payment_status";
  DROP TYPE "public"."enum_orders_fulfillment_status";
  DROP TYPE "public"."enum_orders_currency";
  DROP TYPE "public"."enum_payments_currency";
  DROP TYPE "public"."enum_payments_status";
  DROP TYPE "public"."enum_payments_verification_status";
  DROP TYPE "public"."enum_refunds_currency";
  DROP TYPE "public"."enum_refunds_status";`)
}
