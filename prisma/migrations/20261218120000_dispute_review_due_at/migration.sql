-- Internal admin review deadline on a dispute. Nullable: existing disputes
-- have no deadline until an administrator sets one. Never exposed to
-- dispute participants.
ALTER TABLE "disputes" ADD COLUMN "review_due_at" TIMESTAMP(3);

CREATE INDEX "disputes_status_review_due_at_idx" ON "disputes" ("status", "review_due_at");
