-- Dispute review ownership: a current administrator assignee plus an
-- optimistic-concurrency version bumped on every assignment change.

ALTER TABLE "disputes"
  ADD COLUMN "assignee_id" TEXT,
  ADD COLUMN "assignment_version" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "disputes"
  ADD CONSTRAINT "disputes_assignee_id_fkey"
  FOREIGN KEY ("assignee_id") REFERENCES "users" ("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "disputes_assignee_id_status_raised_at_chain_delivery_id_idx"
  ON "disputes" ("assignee_id", "status", "raised_at", "chain_delivery_id");
