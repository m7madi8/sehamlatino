import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** Phase 2C — private lesson offerings & requests (incremental; safe on phase11.5+ DBs). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  DO $$ BEGIN
    ALTER TYPE "public"."enum_notification_outbox_notification_type" ADD VALUE IF NOT EXISTS 'private_lesson_request_received';
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TYPE "public"."enum_notification_outbox_notification_type" ADD VALUE IF NOT EXISTS 'private_lesson_request_approved';
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TYPE "public"."enum_notification_outbox_notification_type" ADD VALUE IF NOT EXISTS 'private_lesson_request_rejected';
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TYPE "public"."enum_security_audit_logs_subject_type" ADD VALUE IF NOT EXISTS 'private_lesson_request';
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_private_lesson_offerings_status" AS ENUM('draft', 'published', 'archived');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_private_lesson_requests_status" AS ENUM('new', 'under_review', 'contacted', 'approved', 'payment_pending', 'paid', 'rejected', 'expired', 'cancelled');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_private_lesson_requests_preferred_locale" AS ENUM('ar', 'en');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_private_lesson_requests_approval_snapshot_currency" AS ENUM('ILS', 'USD', 'EUR');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  CREATE TABLE IF NOT EXISTS "private_lesson_offerings" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" varchar NOT NULL,
    "session_count" numeric NOT NULL,
    "status" "enum_private_lesson_offerings_status" DEFAULT 'draft' NOT NULL,
    "sort_order" numeric DEFAULT 100,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "private_lesson_offerings_locales" (
    "title" varchar NOT NULL,
    "description" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "private_lesson_requests_status_history" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "from_status" varchar,
    "to_status" varchar NOT NULL,
    "changed_at" timestamp(3) with time zone NOT NULL,
    "actor_id" numeric,
    "note" varchar
  );

  CREATE TABLE IF NOT EXISTS "private_lesson_requests" (
    "id" serial PRIMARY KEY NOT NULL,
    "request_reference" varchar NOT NULL,
    "status" "enum_private_lesson_requests_status" DEFAULT 'new' NOT NULL,
    "full_name" varchar NOT NULL,
    "email" varchar NOT NULL,
    "whatsapp_country_code" varchar NOT NULL,
    "whatsapp_national_number" varchar NOT NULL,
    "whatsapp_e164" varchar NOT NULL,
    "offering_id" integer NOT NULL,
    "offering_snapshot_offering_id" numeric,
    "offering_snapshot_slug" varchar,
    "offering_snapshot_title" varchar,
    "offering_snapshot_session_count" numeric,
    "offering_snapshot_snapshotted_at" timestamp(3) with time zone,
    "customer_notes" varchar,
    "preferred_locale" "enum_private_lesson_requests_preferred_locale" DEFAULT 'ar' NOT NULL,
    "linked_student_id" integer,
    "internal_notes" varchar,
    "customer_rejection_reason" varchar,
    "approval_snapshot_final_price_minor" numeric,
    "approval_snapshot_currency" "enum_private_lesson_requests_approval_snapshot_currency",
    "approval_snapshot_agreement_details" varchar,
    "approval_snapshot_approved_at" timestamp(3) with time zone,
    "approval_snapshot_approved_by_id" integer,
    "review_started_at" timestamp(3) with time zone,
    "contacted_at" timestamp(3) with time zone,
    "rejected_at" timestamp(3) with time zone,
    "rejected_by_id" integer,
    "idempotency_key" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "private_lesson_offerings_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "private_lesson_requests_id" integer;

  DO $$ BEGIN
    ALTER TABLE "private_lesson_offerings_locales" ADD CONSTRAINT "private_lesson_offerings_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."private_lesson_offerings"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "private_lesson_requests_status_history" ADD CONSTRAINT "private_lesson_requests_status_history_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."private_lesson_requests"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "private_lesson_requests" ADD CONSTRAINT "private_lesson_requests_linked_student_id_students_id_fk" FOREIGN KEY ("linked_student_id") REFERENCES "public"."students"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "private_lesson_requests" ADD CONSTRAINT "private_lesson_requests_rejected_by_id_users_id_fk" FOREIGN KEY ("rejected_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "private_lesson_requests" ADD CONSTRAINT "private_lesson_requests_offering_id_private_lesson__1d6a0eec_fk" FOREIGN KEY ("offering_id") REFERENCES "public"."private_lesson_offerings"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "private_lesson_requests" ADD CONSTRAINT "private_lesson_requests_approval_snapshot_approved__1f4a8a2e_fk" FOREIGN KEY ("approval_snapshot_approved_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  CREATE UNIQUE INDEX IF NOT EXISTS "private_lesson_offerings_slug_idx" ON "private_lesson_offerings" USING btree ("slug");
  CREATE INDEX IF NOT EXISTS "private_lesson_offerings_status_idx" ON "private_lesson_offerings" USING btree ("status");
  CREATE UNIQUE INDEX IF NOT EXISTS "private_lesson_offerings_locales_locale_parent_id_unique" ON "private_lesson_offerings_locales" USING btree ("_locale","_parent_id");
  CREATE UNIQUE INDEX IF NOT EXISTS "private_lesson_requests_request_reference_idx" ON "private_lesson_requests" USING btree ("request_reference");
  CREATE UNIQUE INDEX IF NOT EXISTS "private_lesson_requests_idempotency_key_idx" ON "private_lesson_requests" USING btree ("idempotency_key");
  CREATE INDEX IF NOT EXISTS "private_lesson_requests_email_idx" ON "private_lesson_requests" USING btree ("email");
  CREATE INDEX IF NOT EXISTS "private_lesson_requests_whatsapp_e164_idx" ON "private_lesson_requests" USING btree ("whatsapp_e164");
  CREATE INDEX IF NOT EXISTS "private_lesson_requests_status_idx" ON "private_lesson_requests" USING btree ("status");

  DO $$ BEGIN
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_private_lesson_offerings_fk" FOREIGN KEY ("private_lesson_offerings_id") REFERENCES "public"."private_lesson_offerings"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_private_lesson_requests_fk" FOREIGN KEY ("private_lesson_requests_id") REFERENCES "public"."private_lesson_requests"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE IF EXISTS "private_lesson_requests_status_history" CASCADE;
  DROP TABLE IF EXISTS "private_lesson_requests" CASCADE;
  DROP TABLE IF EXISTS "private_lesson_offerings_locales" CASCADE;
  DROP TABLE IF EXISTS "private_lesson_offerings" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "private_lesson_offerings_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "private_lesson_requests_id";
  DROP TYPE IF EXISTS "public"."enum_private_lesson_requests_approval_snapshot_currency";
  DROP TYPE IF EXISTS "public"."enum_private_lesson_requests_preferred_locale";
  DROP TYPE IF EXISTS "public"."enum_private_lesson_requests_status";
  DROP TYPE IF EXISTS "public"."enum_private_lesson_offerings_status";
  `)
}