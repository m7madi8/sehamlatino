import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

/**
 * Durable Hyp success-redirect evidence for VERIFY retries (additive).
 * Does not modify existing payment rows.
 */
export async function up({ payload }: MigrateUpArgs): Promise<void> {
  await payload.db.drizzle.execute(`
    CREATE TYPE "public"."enum_hyp_return_evidence_state" AS ENUM (
      'pending',
      'retrying',
      'verified',
      'needs_review',
      'rejected',
      'resolved'
    );

    CREATE TABLE "public"."hyp_return_evidence" (
      "id" serial PRIMARY KEY NOT NULL,
      "order_reference" varchar NOT NULL,
      "order_id" integer,
      "payment_id" integer,
      "claimed_hyp_transaction_id" varchar,
      "query_hash" char(64) NOT NULL,
      "query_ciphertext" text NOT NULL,
      "state" "enum_hyp_return_evidence_state" NOT NULL DEFAULT 'pending',
      "last_result_code" varchar,
      "attempt_count" integer NOT NULL DEFAULT 0,
      "next_attempt_at" timestamptz,
      "lease_token" varchar,
      "lease_expires_at" timestamptz,
      "resolved_at" timestamptz,
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now()
    );

    CREATE UNIQUE INDEX "hyp_return_evidence_order_ref_query_hash_idx"
      ON "public"."hyp_return_evidence" ("order_reference", "query_hash");

    CREATE INDEX "hyp_return_evidence_state_next_attempt_idx"
      ON "public"."hyp_return_evidence" ("state", "next_attempt_at");

    CREATE INDEX "hyp_return_evidence_order_ref_idx"
      ON "public"."hyp_return_evidence" ("order_reference");
  `)
}

export async function down({ payload }: MigrateDownArgs): Promise<void> {
  await payload.db.drizzle.execute(`
    DROP TABLE IF EXISTS "public"."hyp_return_evidence";
    DROP TYPE IF EXISTS "public"."enum_hyp_return_evidence_state";
  `)
}