import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** Phase 2F — commerce invoices (one per settled order). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE IF NOT EXISTS "commerce_invoices" (
    "id" serial PRIMARY KEY NOT NULL,
    "invoice_number" varchar NOT NULL,
    "order_id" integer NOT NULL,
    "access_token" varchar NOT NULL,
    "customer_email" varchar,
    "customer_name" varchar,
    "amount_minor" numeric NOT NULL,
    "currency" "enum_orders_currency" NOT NULL,
    "issued_at" timestamptz NOT NULL,
    "updated_at" timestamptz DEFAULT now() NOT NULL,
    "created_at" timestamptz DEFAULT now() NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS "commerce_invoices_invoice_number_idx" ON "commerce_invoices" ("invoice_number");
  CREATE UNIQUE INDEX IF NOT EXISTS "commerce_invoices_order_idx" ON "commerce_invoices" ("order_id");
  CREATE UNIQUE INDEX IF NOT EXISTS "commerce_invoices_access_token_idx" ON "commerce_invoices" ("access_token");
  CREATE INDEX IF NOT EXISTS "commerce_invoices_updated_at_idx" ON "commerce_invoices" ("updated_at");
  CREATE INDEX IF NOT EXISTS "commerce_invoices_created_at_idx" ON "commerce_invoices" ("created_at");

  DO $$ BEGIN
    ALTER TABLE "commerce_invoices" ADD CONSTRAINT "commerce_invoices_order_id_orders_id_fk"
      FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "commerce_invoices_id" integer;

  DO $$ BEGIN
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_commerce_invoices_fk"
      FOREIGN KEY ("commerce_invoices_id") REFERENCES "public"."commerce_invoices"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_commerce_invoices_id_idx"
    ON "payload_locked_documents_rels" ("commerce_invoices_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_commerce_invoices_fk";
  DROP INDEX IF EXISTS "payload_locked_documents_rels_commerce_invoices_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "commerce_invoices_id";
  DROP TABLE IF EXISTS "commerce_invoices" CASCADE;
  `)
}