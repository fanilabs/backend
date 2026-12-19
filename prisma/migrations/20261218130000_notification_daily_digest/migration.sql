-- Daily notification digest: per-user opt-in, one batch per user per UTC day,
-- and a nullable back-reference from notifications to the batch they joined.

CREATE TABLE "notification_digest_subscriptions" (
  "user_id"    TEXT NOT NULL,
  "enabled"    BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "notification_digest_subscriptions_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "notification_digest_subscriptions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "notification_digests" (
  "id"          TEXT NOT NULL,
  "user_id"     TEXT NOT NULL,
  "digest_date" DATE NOT NULL,
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notification_digests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_digests_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "notification_digests_user_id_digest_date_key"
  ON "notification_digests" ("user_id", "digest_date");

ALTER TABLE "notifications" ADD COLUMN "digest_id" TEXT;

CREATE INDEX "notifications_digest_id_idx" ON "notifications" ("digest_id");

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_digest_id_fkey"
  FOREIGN KEY ("digest_id") REFERENCES "notification_digests" ("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
