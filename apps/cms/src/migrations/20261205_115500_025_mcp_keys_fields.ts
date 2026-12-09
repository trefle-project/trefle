import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * 025-mcp-read-access (T016) — the key screen's fields (T012) and one « Read »
 * capability per generic tool (T015). Keys made before this (dev only: the
 * feature was never released) are backfilled first: no label → « Key <id> »,
 * expiry = creation + 30 days, so the NOT NULL constraints cannot fail.
 * `down` drops the columns and the label constraint.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  UPDATE "payload_mcp_api_keys" SET "label" = 'Key ' || "id" WHERE "label" IS NULL OR "label" = '';
  ALTER TABLE "payload_mcp_api_keys" ALTER COLUMN "label" SET NOT NULL;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "domains_find" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "redirects_find" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "languages_find" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "categories_find" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "fonts_find" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "opt_in_emails_find" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "media_find" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "expires_at" timestamp(3) with time zone;
  UPDATE "payload_mcp_api_keys" SET "expires_at" = "created_at" + interval '30 days' WHERE "expires_at" IS NULL;
  ALTER TABLE "payload_mcp_api_keys" ALTER COLUMN "expires_at" SET NOT NULL;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "last_used_at" timestamp(3) with time zone;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_mcp_api_keys" ALTER COLUMN "label" DROP NOT NULL;
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN IF EXISTS "domains_find";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN IF EXISTS "redirects_find";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN IF EXISTS "languages_find";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN IF EXISTS "categories_find";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN IF EXISTS "fonts_find";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN IF EXISTS "opt_in_emails_find";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN IF EXISTS "media_find";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN IF EXISTS "expires_at";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN IF EXISTS "last_used_at";`)
}
