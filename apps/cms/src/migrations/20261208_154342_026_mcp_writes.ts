import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * 026-mcp-draft-writes (data-model.md) — write windows, pending changes, the
 * `mcp_last_change` group on pages and articles, five activity types.
 *
 * Down drops the two tables and the new columns. The activity enum values
 * stay (Postgres cannot drop a value without rebuilding the type, and rows
 * may use them); harmless, as in 025.
 */

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_mcp_write_windows_close_reason" AS ENUM('member', 'admin', 'expiry', 'cap', 'key', 'member-change', 'totp-reset');
  CREATE TYPE "public"."enum_mcp_pending_changes_kind" AS ENUM('update', 'create-redirect');
  CREATE TYPE "public"."enum_mcp_pending_changes_state" AS ENUM('pending', 'applied', 'discarded');
  CREATE TYPE "public"."enum_mcp_pending_changes_discard_reason" AS ENUM('member', 'target-unpublished', 'target-deleted');
  ALTER TYPE "public"."enum_activity_log_type" ADD VALUE IF NOT EXISTS 'mcp-window-opened';
  ALTER TYPE "public"."enum_activity_log_type" ADD VALUE IF NOT EXISTS 'mcp-window-closed';
  ALTER TYPE "public"."enum_activity_log_type" ADD VALUE IF NOT EXISTS 'mcp-write';
  ALTER TYPE "public"."enum_activity_log_type" ADD VALUE IF NOT EXISTS 'mcp-change-applied';
  ALTER TYPE "public"."enum_activity_log_type" ADD VALUE IF NOT EXISTS 'mcp-change-discarded';
  CREATE TABLE "mcp_write_windows" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key_id" integer,
  	"member_id" integer,
  	"opened_at" timestamp(3) with time zone NOT NULL,
  	"ends_at" timestamp(3) with time zone NOT NULL,
  	"totp_step" numeric,
  	"writes" numeric DEFAULT 0 NOT NULL,
  	"closed_at" timestamp(3) with time zone,
  	"closed_by_id" integer,
  	"close_reason" "enum_mcp_write_windows_close_reason",
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "mcp_pending_changes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"kind" "enum_mcp_pending_changes_kind" NOT NULL,
  	"domain_id" integer,
  	"fields" jsonb NOT NULL,
  	"key_id" integer,
  	"member_id" integer,
  	"state" "enum_mcp_pending_changes_state" DEFAULT 'pending' NOT NULL,
  	"decided_by_id" integer,
  	"decided_at" timestamp(3) with time zone,
  	"discard_reason" "enum_mcp_pending_changes_discard_reason",
  	"pending_key" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "mcp_pending_changes_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"pages_id" integer,
  	"articles_id" integer
  );
  
  ALTER TABLE "pages" ADD COLUMN "mcp_last_change_key_label" varchar;
  ALTER TABLE "pages" ADD COLUMN "mcp_last_change_at" timestamp(3) with time zone;
  ALTER TABLE "articles" ADD COLUMN "mcp_last_change_key_label" varchar;
  ALTER TABLE "articles" ADD COLUMN "mcp_last_change_at" timestamp(3) with time zone;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "mcp_write_windows_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "mcp_pending_changes_id" integer;
  ALTER TABLE "mcp_write_windows" ADD CONSTRAINT "mcp_write_windows_key_id_payload_mcp_api_keys_id_fk" FOREIGN KEY ("key_id") REFERENCES "public"."payload_mcp_api_keys"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "mcp_write_windows" ADD CONSTRAINT "mcp_write_windows_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "mcp_write_windows" ADD CONSTRAINT "mcp_write_windows_closed_by_id_users_id_fk" FOREIGN KEY ("closed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "mcp_pending_changes" ADD CONSTRAINT "mcp_pending_changes_domain_id_domains_id_fk" FOREIGN KEY ("domain_id") REFERENCES "public"."domains"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "mcp_pending_changes" ADD CONSTRAINT "mcp_pending_changes_key_id_payload_mcp_api_keys_id_fk" FOREIGN KEY ("key_id") REFERENCES "public"."payload_mcp_api_keys"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "mcp_pending_changes" ADD CONSTRAINT "mcp_pending_changes_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "mcp_pending_changes" ADD CONSTRAINT "mcp_pending_changes_decided_by_id_users_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "mcp_pending_changes_rels" ADD CONSTRAINT "mcp_pending_changes_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."mcp_pending_changes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "mcp_pending_changes_rels" ADD CONSTRAINT "mcp_pending_changes_rels_pages_fk" FOREIGN KEY ("pages_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "mcp_pending_changes_rels" ADD CONSTRAINT "mcp_pending_changes_rels_articles_fk" FOREIGN KEY ("articles_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "mcp_write_windows_key_idx" ON "mcp_write_windows" USING btree ("key_id");
  CREATE INDEX "mcp_write_windows_member_idx" ON "mcp_write_windows" USING btree ("member_id");
  CREATE INDEX "mcp_write_windows_closed_by_idx" ON "mcp_write_windows" USING btree ("closed_by_id");
  CREATE INDEX "mcp_write_windows_updated_at_idx" ON "mcp_write_windows" USING btree ("updated_at");
  CREATE INDEX "mcp_write_windows_created_at_idx" ON "mcp_write_windows" USING btree ("created_at");
  CREATE INDEX "key_closedAt_endsAt_idx" ON "mcp_write_windows" USING btree ("key_id","closed_at","ends_at");
  CREATE INDEX "mcp_pending_changes_domain_idx" ON "mcp_pending_changes" USING btree ("domain_id");
  CREATE INDEX "mcp_pending_changes_key_idx" ON "mcp_pending_changes" USING btree ("key_id");
  CREATE INDEX "mcp_pending_changes_member_idx" ON "mcp_pending_changes" USING btree ("member_id");
  CREATE INDEX "mcp_pending_changes_state_idx" ON "mcp_pending_changes" USING btree ("state");
  CREATE INDEX "mcp_pending_changes_decided_by_idx" ON "mcp_pending_changes" USING btree ("decided_by_id");
  CREATE UNIQUE INDEX "mcp_pending_changes_pending_key_idx" ON "mcp_pending_changes" USING btree ("pending_key");
  CREATE INDEX "mcp_pending_changes_updated_at_idx" ON "mcp_pending_changes" USING btree ("updated_at");
  CREATE INDEX "mcp_pending_changes_created_at_idx" ON "mcp_pending_changes" USING btree ("created_at");
  CREATE INDEX "mcp_pending_changes_rels_order_idx" ON "mcp_pending_changes_rels" USING btree ("order");
  CREATE INDEX "mcp_pending_changes_rels_parent_idx" ON "mcp_pending_changes_rels" USING btree ("parent_id");
  CREATE INDEX "mcp_pending_changes_rels_path_idx" ON "mcp_pending_changes_rels" USING btree ("path");
  CREATE INDEX "mcp_pending_changes_rels_pages_id_idx" ON "mcp_pending_changes_rels" USING btree ("pages_id");
  CREATE INDEX "mcp_pending_changes_rels_articles_id_idx" ON "mcp_pending_changes_rels" USING btree ("articles_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_mcp_write_windows_fk" FOREIGN KEY ("mcp_write_windows_id") REFERENCES "public"."mcp_write_windows"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_mcp_pending_changes_fk" FOREIGN KEY ("mcp_pending_changes_id") REFERENCES "public"."mcp_pending_changes"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_mcp_write_windows_id_idx" ON "payload_locked_documents_rels" USING btree ("mcp_write_windows_id");
  CREATE INDEX "payload_locked_documents_rels_mcp_pending_changes_id_idx" ON "payload_locked_documents_rels" USING btree ("mcp_pending_changes_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "mcp_write_windows" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "mcp_pending_changes" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "mcp_pending_changes_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "mcp_write_windows" CASCADE;
  DROP TABLE "mcp_pending_changes" CASCADE;
  DROP TABLE "mcp_pending_changes_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_mcp_write_windows_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_mcp_pending_changes_fk";
  
  DROP INDEX "payload_locked_documents_rels_mcp_write_windows_id_idx";
  DROP INDEX "payload_locked_documents_rels_mcp_pending_changes_id_idx";
  ALTER TABLE "pages" DROP COLUMN "mcp_last_change_key_label";
  ALTER TABLE "pages" DROP COLUMN "mcp_last_change_at";
  ALTER TABLE "articles" DROP COLUMN "mcp_last_change_key_label";
  ALTER TABLE "articles" DROP COLUMN "mcp_last_change_at";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "mcp_write_windows_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "mcp_pending_changes_id";
  DROP TYPE "public"."enum_mcp_write_windows_close_reason";
  DROP TYPE "public"."enum_mcp_pending_changes_kind";
  DROP TYPE "public"."enum_mcp_pending_changes_state";
  DROP TYPE "public"."enum_mcp_pending_changes_discard_reason";`)
}
