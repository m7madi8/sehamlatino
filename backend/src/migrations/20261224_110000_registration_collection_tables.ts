import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/** Service offerings + registration requests tables (collections were added without create migration). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  DO $$ BEGIN
    CREATE TYPE "public"."enum_service_offerings_kind" AS ENUM('in_person_course', 'in_person_class', 'self_development', 'bundle');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_service_offerings_status" AS ENUM('draft', 'published', 'archived');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_registration_requests_status" AS ENUM('new', 'under_review', 'accepted', 'rejected', 'payment_pending', 'paid', 'completed');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_registration_service_kind" AS ENUM('online_course', 'private_lesson_offering', 'studio_offering');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_registration_requests_gender" AS ENUM('female', 'male', 'other', 'prefer_not_say');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_registration_requests_preferred_locale" AS ENUM('ar', 'en');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_registration_requests_whatsapp_status" AS ENUM('not_sent', 'sent', 'failed', 'not_configured');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  CREATE TABLE IF NOT EXISTS "service_offerings" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" varchar NOT NULL,
    "kind" "enum_service_offerings_kind" NOT NULL,
    "audience_eligibility" "enum_audience_eligibility" DEFAULT 'all' NOT NULL,
    "pricing_mode" "enum_service_pricing_mode" DEFAULT 'quote_required' NOT NULL,
    "default_price_minor" numeric,
    "currency" "enum_courses_pricing_currency",
    "status" "enum_service_offerings_status" DEFAULT 'draft' NOT NULL,
    "sort_order" numeric DEFAULT 100,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "service_offerings_locales" (
    "title" varchar NOT NULL,
    "description" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "registration_requests_status_history" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "from_status" varchar,
    "to_status" varchar NOT NULL,
    "changed_at" timestamp(3) with time zone NOT NULL,
    "actor_id" numeric,
    "note" varchar
  );

  CREATE TABLE IF NOT EXISTS "registration_requests" (
    "id" serial PRIMARY KEY NOT NULL,
    "request_reference" varchar NOT NULL,
    "status" "enum_registration_requests_status" DEFAULT 'new' NOT NULL,
    "service_kind" "enum_registration_service_kind" NOT NULL,
    "course_id" integer,
    "private_lesson_offering_id" integer,
    "studio_offering_id" integer,
    "service_snapshot" jsonb,
    "full_name" varchar NOT NULL,
    "email" varchar NOT NULL,
    "whatsapp_country_code" varchar NOT NULL,
    "whatsapp_national_number" varchar NOT NULL,
    "whatsapp_e164" varchar NOT NULL,
    "location" varchar NOT NULL,
    "gender" "enum_registration_requests_gender" NOT NULL,
    "customer_notes" varchar,
    "preferred_locale" "enum_registration_requests_preferred_locale" DEFAULT 'ar' NOT NULL,
    "audience_eligibility_at_submit" "enum_audience_eligibility",
    "linked_student_id" integer,
    "linked_order_id" integer,
    "internal_notes" varchar,
    "customer_rejection_reason" varchar,
    "approval_snapshot_final_price_minor" numeric,
    "approval_snapshot_currency" "enum_courses_pricing_currency",
    "approval_snapshot_agreement_details" varchar,
    "approval_snapshot_approved_at" timestamp(3) with time zone,
    "approval_snapshot_approved_by_id" integer,
    "payment_link_url" varchar,
    "whatsapp_status" "enum_registration_requests_whatsapp_status" DEFAULT 'not_sent',
    "whatsapp_idempotency_key" varchar,
    "whatsapp_attempts" numeric DEFAULT 0,
    "whatsapp_last_error" varchar,
    "whatsapp_paid_status" "enum_registration_requests_whatsapp_status" DEFAULT 'not_sent',
    "whatsapp_paid_idempotency_key" varchar,
    "idempotency_key" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "service_offerings_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "registration_requests_id" integer;

  DO $$ BEGIN
    ALTER TABLE "service_offerings_locales" ADD CONSTRAINT "service_offerings_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."service_offerings"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "registration_requests_status_history" ADD CONSTRAINT "registration_requests_status_history_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."registration_requests"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "registration_requests" ADD CONSTRAINT "registration_requests_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "registration_requests" ADD CONSTRAINT "registration_requests_private_lesson_offering_id_fk" FOREIGN KEY ("private_lesson_offering_id") REFERENCES "public"."private_lesson_offerings"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "registration_requests" ADD CONSTRAINT "registration_requests_studio_offering_id_fk" FOREIGN KEY ("studio_offering_id") REFERENCES "public"."service_offerings"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "registration_requests" ADD CONSTRAINT "registration_requests_linked_student_id_students_id_fk" FOREIGN KEY ("linked_student_id") REFERENCES "public"."students"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "registration_requests" ADD CONSTRAINT "registration_requests_linked_order_id_orders_id_fk" FOREIGN KEY ("linked_order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "registration_requests" ADD CONSTRAINT "registration_requests_approval_snapshot_approved_by_id_users_id_fk" FOREIGN KEY ("approval_snapshot_approved_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "orders" ADD CONSTRAINT "orders_registration_request_id_registration_requests_id_fk" FOREIGN KEY ("registration_request_id") REFERENCES "public"."registration_requests"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  CREATE UNIQUE INDEX IF NOT EXISTS "service_offerings_slug_idx" ON "service_offerings" USING btree ("slug");
  CREATE INDEX IF NOT EXISTS "service_offerings_status_idx" ON "service_offerings" USING btree ("status");
  CREATE UNIQUE INDEX IF NOT EXISTS "service_offerings_locales_locale_parent_id_unique" ON "service_offerings_locales" USING btree ("_locale","_parent_id");

  CREATE UNIQUE INDEX IF NOT EXISTS "registration_requests_request_reference_idx" ON "registration_requests" USING btree ("request_reference");
  CREATE UNIQUE INDEX IF NOT EXISTS "registration_requests_idempotency_key_idx" ON "registration_requests" USING btree ("idempotency_key");
  CREATE UNIQUE INDEX IF NOT EXISTS "registration_requests_whatsapp_idempotency_key_idx" ON "registration_requests" USING btree ("whatsapp_idempotency_key");
  CREATE UNIQUE INDEX IF NOT EXISTS "registration_requests_whatsapp_paid_idempotency_key_idx" ON "registration_requests" USING btree ("whatsapp_paid_idempotency_key");
  CREATE INDEX IF NOT EXISTS "registration_requests_email_idx" ON "registration_requests" USING btree ("email");
  CREATE INDEX IF NOT EXISTS "registration_requests_whatsapp_e164_idx" ON "registration_requests" USING btree ("whatsapp_e164");
  CREATE INDEX IF NOT EXISTS "registration_requests_status_idx" ON "registration_requests" USING btree ("status");
  CREATE INDEX IF NOT EXISTS "registration_requests_service_kind_idx" ON "registration_requests" USING btree ("service_kind");

  DO $$ BEGIN
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_service_offerings_fk" FOREIGN KEY ("service_offerings_id") REFERENCES "public"."service_offerings"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_registration_requests_fk" FOREIGN KEY ("registration_requests_id") REFERENCES "public"."registration_requests"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE IF EXISTS "registration_requests_status_history" CASCADE;
  DROP TABLE IF EXISTS "registration_requests" CASCADE;
  DROP TABLE IF EXISTS "service_offerings_locales" CASCADE;
  DROP TABLE IF EXISTS "service_offerings" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "service_offerings_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "registration_requests_id";
  DROP TYPE IF EXISTS "public"."enum_registration_requests_whatsapp_status";
  DROP TYPE IF EXISTS "public"."enum_registration_requests_preferred_locale";
  DROP TYPE IF EXISTS "public"."enum_registration_requests_gender";
  DROP TYPE IF EXISTS "public"."enum_registration_service_kind";
  DROP TYPE IF EXISTS "public"."enum_registration_requests_status";
  DROP TYPE IF EXISTS "public"."enum_service_offerings_status";
  DROP TYPE IF EXISTS "public"."enum_service_offerings_kind";
  `)
}