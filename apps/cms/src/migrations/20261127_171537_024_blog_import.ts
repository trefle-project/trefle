import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_blog_imports_status" AS ENUM('new', 'analysed', 'queued', 'running', 'done', 'failed', 'cancelled');
  ALTER TYPE "public"."enum_payload_jobs_log_task_slug" ADD VALUE 'blog-import';
  ALTER TYPE "public"."enum_payload_jobs_task_slug" ADD VALUE 'blog-import';
  CREATE TABLE "blog_imports_video_replacements" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"guid" varchar,
  	"post_title" varchar,
  	"post_date" timestamp(3) with time zone,
  	"url" varchar
  );
  
  CREATE TABLE "blog_imports" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"domain_id" integer NOT NULL,
  	"status" "enum_blog_imports_status" DEFAULT 'new' NOT NULL,
  	"file_name" varchar,
  	"summary" jsonb,
  	"cancel_requested" boolean DEFAULT false,
  	"report" jsonb,
  	"started_at" timestamp(3) with time zone,
  	"finished_at" timestamp(3) with time zone,
  	"source" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "pages" ADD COLUMN "blog_import_id" integer;
  ALTER TABLE "articles" ADD COLUMN "blog_import_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "blog_imports_id" integer;
  ALTER TABLE "blog_imports_video_replacements" ADD CONSTRAINT "blog_imports_video_replacements_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."blog_imports"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "blog_imports" ADD CONSTRAINT "blog_imports_domain_id_domains_id_fk" FOREIGN KEY ("domain_id") REFERENCES "public"."domains"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "blog_imports_video_replacements_order_idx" ON "blog_imports_video_replacements" USING btree ("_order");
  CREATE INDEX "blog_imports_video_replacements_parent_id_idx" ON "blog_imports_video_replacements" USING btree ("_parent_id");
  CREATE INDEX "blog_imports_domain_idx" ON "blog_imports" USING btree ("domain_id");
  CREATE INDEX "blog_imports_updated_at_idx" ON "blog_imports" USING btree ("updated_at");
  CREATE INDEX "blog_imports_created_at_idx" ON "blog_imports" USING btree ("created_at");
  ALTER TABLE "pages" ADD CONSTRAINT "pages_blog_import_id_blog_imports_id_fk" FOREIGN KEY ("blog_import_id") REFERENCES "public"."blog_imports"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "articles" ADD CONSTRAINT "articles_blog_import_id_blog_imports_id_fk" FOREIGN KEY ("blog_import_id") REFERENCES "public"."blog_imports"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_blog_imports_fk" FOREIGN KEY ("blog_imports_id") REFERENCES "public"."blog_imports"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pages_blog_import_idx" ON "pages" USING btree ("blog_import_id");
  CREATE INDEX "articles_blog_import_idx" ON "articles" USING btree ("blog_import_id");
  CREATE INDEX "payload_locked_documents_rels_blog_imports_id_idx" ON "payload_locked_documents_rels" USING btree ("blog_imports_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "blog_imports_video_replacements" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "blog_imports" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "blog_imports_video_replacements" CASCADE;
  DROP TABLE "blog_imports" CASCADE;
  ALTER TABLE "pages" DROP CONSTRAINT IF EXISTS "pages_blog_import_id_blog_imports_id_fk";
  
  ALTER TABLE "articles" DROP CONSTRAINT IF EXISTS "articles_blog_import_id_blog_imports_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_blog_imports_fk";
  
  ALTER TABLE "payload_jobs_log" ALTER COLUMN "task_slug" SET DATA TYPE text;
  DROP TYPE "public"."enum_payload_jobs_log_task_slug";
  CREATE TYPE "public"."enum_payload_jobs_log_task_slug" AS ENUM('inline', 'retention-sweep', 'page-import', 'page-import-sweep', 'site-import', 'ab-analysis');
  ALTER TABLE "payload_jobs_log" ALTER COLUMN "task_slug" SET DATA TYPE "public"."enum_payload_jobs_log_task_slug" USING "task_slug"::"public"."enum_payload_jobs_log_task_slug";
  ALTER TABLE "payload_jobs" ALTER COLUMN "task_slug" SET DATA TYPE text;
  DROP TYPE "public"."enum_payload_jobs_task_slug";
  CREATE TYPE "public"."enum_payload_jobs_task_slug" AS ENUM('inline', 'retention-sweep', 'page-import', 'page-import-sweep', 'site-import', 'ab-analysis');
  ALTER TABLE "payload_jobs" ALTER COLUMN "task_slug" SET DATA TYPE "public"."enum_payload_jobs_task_slug" USING "task_slug"::"public"."enum_payload_jobs_task_slug";
  DROP INDEX IF EXISTS "pages_blog_import_idx";
  DROP INDEX IF EXISTS "articles_blog_import_idx";
  DROP INDEX IF EXISTS "payload_locked_documents_rels_blog_imports_id_idx";
  ALTER TABLE "pages" DROP COLUMN "blog_import_id";
  ALTER TABLE "articles" DROP COLUMN "blog_import_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "blog_imports_id";
  DROP TYPE "public"."enum_blog_imports_status";`)
}
