-- Self-service account deactivation: a nullable timestamp on users.
-- NULL means active; non-NULL means deactivated (login and refresh refuse it).
-- Nullable with no default, so existing rows are all active with no backfill.

ALTER TABLE "users" ADD COLUMN "deactivated_at" TIMESTAMP(3);
