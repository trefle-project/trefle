import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_categories_article_order" AS ENUM('newest', 'oldest');
  ALTER TABLE "categories" ADD COLUMN "article_order" "enum_categories_article_order" DEFAULT 'newest';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "categories" DROP COLUMN "article_order";
  DROP TYPE "public"."enum_categories_article_order";`)
}
