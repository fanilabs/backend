-- Issue #840: staged account email change. The replacement address is held in
-- `pending_email` until its owner confirms control of it; `email` remains the
-- authoritative login address until then. The unique index guarantees two
-- accounts cannot hold the same pending claim concurrently (NULLs are exempt).

ALTER TABLE "users" ADD COLUMN "pending_email" VARCHAR(254);

CREATE UNIQUE INDEX "users_pending_email_key" ON "users"("pending_email");
