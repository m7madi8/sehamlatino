import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_enrollments_status" AS ENUM('scheduled', 'active', 'revoked');
  CREATE TYPE "public"."enum_enrollments_source" AS ENUM('manual', 'purchase', 'gift', 'migration');
  CREATE TYPE "public"."enum_enrollments_access_policy_snapshot_kind" AS ENUM('calendar_months', 'fixed_days', 'lifetime');
  DO $$ BEGIN ALTER TYPE "public"."enum_security_audit_logs_subject_type" ADD VALUE IF NOT EXISTS 'enrollment'; EXCEPTION WHEN duplicate_object THEN null; END $$;
  CREATE TABLE "enrollments" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"student_id" integer NOT NULL,
  	"course_id" integer NOT NULL,
  	"status" "enum_enrollments_status" DEFAULT 'active' NOT NULL,
  	"source" "enum_enrollments_source" DEFAULT 'manual' NOT NULL,
  	"source_reference" varchar,
  	"starts_at" timestamp(3) with time zone NOT NULL,
  	"expires_at" timestamp(3) with time zone,
  	"granted_at" timestamp(3) with time zone,
  	"granted_by_id" integer,
  	"revoked_at" timestamp(3) with time zone,
  	"revoked_by_id" integer,
  	"revocation_reason" varchar,
  	"access_policy_snapshot_kind" "enum_enrollments_access_policy_snapshot_kind",
  	"access_policy_snapshot_value" numeric,
  	"access_policy_snapshot_course_id" numeric,
  	"access_policy_snapshot_course_slug" varchar,
  	"access_policy_snapshot_snapshotted_at" timestamp(3) with time zone,
  	"admin_notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "enrollments_id" integer;
  ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_granted_by_id_users_id_fk" FOREIGN KEY ("granted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_revoked_by_id_users_id_fk" FOREIGN KEY ("revoked_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "enrollments_student_idx" ON "enrollments" USING btree ("student_id");
  CREATE INDEX "enrollments_course_idx" ON "enrollments" USING btree ("course_id");
  CREATE INDEX "enrollments_status_idx" ON "enrollments" USING btree ("status");
  CREATE INDEX "enrollments_source_idx" ON "enrollments" USING btree ("source");
  CREATE UNIQUE INDEX "enrollments_source_reference_idx" ON "enrollments" USING btree ("source_reference");
  CREATE INDEX "enrollments_granted_by_idx" ON "enrollments" USING btree ("granted_by_id");
  CREATE INDEX "enrollments_revoked_by_idx" ON "enrollments" USING btree ("revoked_by_id");
  CREATE INDEX "enrollments_updated_at_idx" ON "enrollments" USING btree ("updated_at");
  CREATE INDEX "enrollments_created_at_idx" ON "enrollments" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_enrollments_fk" FOREIGN KEY ("enrollments_id") REFERENCES "public"."enrollments"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_enrollments_id_idx" ON "payload_locked_documents_rels" USING btree ("enrollments_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "enrollments" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "enrollments" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_enrollments_fk";
  
  ALTER TABLE "security_audit_logs" ALTER COLUMN "subject_type" SET DATA TYPE text;
  DROP TYPE "public"."enum_security_audit_logs_subject_type";
  CREATE TYPE "public"."enum_security_audit_logs_subject_type" AS ENUM('user', 'student', 'course', 'lesson');
  ALTER TABLE "security_audit_logs" ALTER COLUMN "subject_type" SET DATA TYPE "public"."enum_security_audit_logs_subject_type" USING "subject_type"::"public"."enum_security_audit_logs_subject_type";
  DROP INDEX "payload_locked_documents_rels_enrollments_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "enrollments_id";
  DROP TYPE "public"."enum_enrollments_status";
  DROP TYPE "public"."enum_enrollments_source";
  DROP TYPE "public"."enum_enrollments_access_policy_snapshot_kind";`)
}
