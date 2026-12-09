import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * 024-blog (T072) — queues, once, the job that gives the articles saved before
 * this release their YouTube thumbnails (jobs/videoPosters.ts). Its own
 * migration: a new enum value can only be used once the migration that added
 * it is committed. The job runs on the `imports` queue (every minute).
 */
export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  await payload.jobs.queue({ task: 'video-posters', input: {}, queue: 'imports', req })
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DELETE FROM "payload_jobs" WHERE "task_slug" = 'video-posters' AND "completed_at" IS NULL;`)
}
