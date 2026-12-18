-- Issue #829: per-user sign-in activity. Written on every successful login;
-- the auth module prunes each user's rows to the most recent 20.

CREATE TABLE "sign_in_events" (
  "id"          TEXT NOT NULL,
  "user_id"     TEXT NOT NULL,
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "sign_in_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sign_in_events_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "sign_in_events_user_id_created_at_idx"
  ON "sign_in_events" ("user_id", "created_at" DESC);
