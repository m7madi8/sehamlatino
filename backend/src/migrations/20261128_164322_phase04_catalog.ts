import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Incremental Phase 04 catalog schema — preserves existing Phase 03 data.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`DO $$ BEGIN CREATE TYPE "public"."_locales" AS ENUM('ar', 'en'); EXCEPTION WHEN duplicate_object THEN null; END $$;`)
  await db.execute(
    sql`DO $$ BEGIN ALTER TYPE "public"."enum_security_audit_logs_subject_type" ADD VALUE IF NOT EXISTS 'course'; EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  )
  await db.execute(
    sql`DO $$ BEGIN ALTER TYPE "public"."enum_security_audit_logs_subject_type" ADD VALUE IF NOT EXISTS 'lesson'; EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  )

  const createEnum = (name: string, labels: string) =>
    db.execute(
      sql.raw(
        `DO $$ BEGIN CREATE TYPE "public"."${name}" AS ENUM(${labels}); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      ),
    )
  await createEnum('enum_courses_pricing_currency', `'ILS', 'USD', 'EUR'`)
  await createEnum('enum_courses_level', `'beginner', 'intermediate', 'advanced'`)
  await createEnum('enum_courses_course_type', `'online_program', 'combination'`)
  await createEnum('enum_courses_access_duration_kind', `'calendar_months', 'fixed_days', 'lifetime'`)
  await createEnum('enum_courses_status', `'draft', 'coming_soon', 'published', 'archived'`)
  await createEnum('enum_courses_visibility', `'private', 'public'`)
  await createEnum('enum_lessons_status', `'draft', 'published'`)
  await createEnum('enum_lessons_video_provider', `'unconfigured', 'bunny'`)
  await createEnum(
    'enum_academy_settings_supported_display_currencies',
    `'ILS', 'USD', 'EUR'`,
  )
  await createEnum('enum_academy_settings_default_locale', `'ar', 'en'`)

  await db.execute(sql`
  CREATE TABLE IF NOT EXISTS "courses_pricing" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "currency" "enum_courses_pricing_currency" NOT NULL,
    "amount_minor" numeric NOT NULL,
    "enabled" boolean DEFAULT true,
    "accepted_for_payment" boolean DEFAULT false
  );

  CREATE TABLE IF NOT EXISTS "courses" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" varchar NOT NULL,
    "level" "enum_courses_level" DEFAULT 'beginner',
    "course_type" "enum_courses_course_type" DEFAULT 'online_program',
    "instructor" varchar DEFAULT 'Seham Latino',
    "cover_image_id" integer,
    "promotional_media_id" integer,
    "sort_order" numeric DEFAULT 100,
    "featured" boolean DEFAULT false,
    "access_duration_kind" "enum_courses_access_duration_kind" DEFAULT 'calendar_months' NOT NULL,
    "access_duration_value" numeric,
    "status" "enum_courses_status" DEFAULT 'draft' NOT NULL,
    "visibility" "enum_courses_visibility" DEFAULT 'private' NOT NULL,
    "purchasable" boolean DEFAULT false,
    "published_at" timestamp(3) with time zone,
    "catalog_ready" boolean DEFAULT false,
    "commercial_ready" boolean DEFAULT false,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "courses_locales" (
    "title" varchar NOT NULL,
    "subtitle" varchar,
    "short_description" varchar,
    "description" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "lessons" (
    "id" serial PRIMARY KEY NOT NULL,
    "course_id" integer NOT NULL,
    "sort_order" numeric NOT NULL,
    "duration_seconds" numeric,
    "status" "enum_lessons_status" DEFAULT 'draft' NOT NULL,
    "preview_allowed" boolean DEFAULT false,
    "thumbnail_id" integer,
    "video_provider" "enum_lessons_video_provider" DEFAULT 'unconfigured',
    "bunny_video_id" varchar,
    "bunny_library_id" varchar,
    "video_configured" boolean DEFAULT false,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "lessons_locales" (
    "title" varchar NOT NULL,
    "description" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "academy_settings_supported_display_currencies" (
    "order" integer NOT NULL,
    "parent_id" integer NOT NULL,
    "value" "enum_academy_settings_supported_display_currencies",
    "id" serial PRIMARY KEY NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "academy_settings" (
    "id" serial PRIMARY KEY NOT NULL,
    "academy_name" varchar DEFAULT 'Seham Latino' NOT NULL,
    "default_locale" "enum_academy_settings_default_locale" DEFAULT 'ar',
    "contact_email" varchar DEFAULT 'info.sehamlatino@gmail.com',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  CREATE TABLE IF NOT EXISTS "academy_settings_locales" (
    "public_support_note" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );
  `)

  await db.execute(sql`
  DO $$ BEGIN
    ALTER TABLE "courses_pricing" ADD CONSTRAINT "courses_pricing_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "courses" ADD CONSTRAINT "courses_cover_image_id_media_id_fk" FOREIGN KEY ("cover_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "courses" ADD CONSTRAINT "courses_promotional_media_id_media_id_fk" FOREIGN KEY ("promotional_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "courses_locales" ADD CONSTRAINT "courses_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "lessons" ADD CONSTRAINT "lessons_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "lessons" ADD CONSTRAINT "lessons_thumbnail_id_media_id_fk" FOREIGN KEY ("thumbnail_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "lessons_locales" ADD CONSTRAINT "lessons_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  CREATE UNIQUE INDEX IF NOT EXISTS "courses_slug_idx" ON "courses" USING btree ("slug");
  CREATE INDEX IF NOT EXISTS "courses_status_idx" ON "courses" USING btree ("status");
  CREATE INDEX IF NOT EXISTS "courses_visibility_idx" ON "courses" USING btree ("visibility");
  CREATE INDEX IF NOT EXISTS "courses_sort_order_idx" ON "courses" USING btree ("sort_order");
  CREATE INDEX IF NOT EXISTS "courses_featured_idx" ON "courses" USING btree ("featured");
  CREATE INDEX IF NOT EXISTS "lessons_course_idx" ON "lessons" USING btree ("course_id");
  CREATE INDEX IF NOT EXISTS "lessons_sort_order_idx" ON "lessons" USING btree ("sort_order");
  CREATE UNIQUE INDEX IF NOT EXISTS "courses_locales_locale_parent_id_unique" ON "courses_locales" USING btree ("_locale","_parent_id");
  CREATE UNIQUE INDEX IF NOT EXISTS "lessons_locales_locale_parent_id_unique" ON "lessons_locales" USING btree ("_locale","_parent_id");

  DO $$ BEGIN
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "courses_id" integer;
  EXCEPTION WHEN duplicate_column THEN null; END $$;

  DO $$ BEGIN
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "lessons_id" integer;
  EXCEPTION WHEN duplicate_column THEN null; END $$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP TABLE IF EXISTS "lessons_locales" CASCADE;
    DROP TABLE IF EXISTS "lessons" CASCADE;
    DROP TABLE IF EXISTS "courses_locales" CASCADE;
    DROP TABLE IF EXISTS "courses_pricing" CASCADE;
    DROP TABLE IF EXISTS "courses" CASCADE;
    DROP TABLE IF EXISTS "academy_settings_locales" CASCADE;
    DROP TABLE IF EXISTS "academy_settings_supported_display_currencies" CASCADE;
    DROP TABLE IF EXISTS "academy_settings" CASCADE;
  `)
}