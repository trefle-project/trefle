import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "domains" ADD COLUMN "blog_logo_id" integer;
  ALTER TABLE "domains" ADD COLUMN "blog_css" varchar;
  ALTER TABLE "domains" ADD CONSTRAINT "domains_blog_logo_id_media_id_fk" FOREIGN KEY ("blog_logo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "domains_blog_blog_logo_idx" ON "domains" USING btree ("blog_logo_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "domains" DROP CONSTRAINT IF EXISTS "domains_blog_logo_id_media_id_fk";
  
  DROP INDEX IF EXISTS "domains_blog_blog_logo_idx";
  ALTER TABLE "domains" DROP COLUMN IF EXISTS "blog_logo_id";
  ALTER TABLE "domains" DROP COLUMN IF EXISTS "blog_css";`)
}
