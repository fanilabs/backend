-- Issue #808: per-user temporary notification snooze.
-- Absence of a row means no snooze. A row whose snoozed_until is in the past
-- has expired and no longer suppresses dispatch; no write is needed at expiry.

CREATE TABLE "notification_snoozes" (
  "id"            TEXT NOT NULL,
  "user_id"       TEXT NOT NULL,
  "snoozed_until" TIMESTAMP(3) NOT NULL,
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"    TIMESTAMP(3) NOT NULL,

  CONSTRAINT "notification_snoozes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_snoozes_user_id_key" UNIQUE ("user_id"),
  CONSTRAINT "notification_snoozes_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);
