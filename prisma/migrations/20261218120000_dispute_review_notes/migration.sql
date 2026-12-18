-- Issue #821: private administrator review notes attached to disputes.
-- Read and written only by the admin module; never returned to participants.

CREATE TABLE "dispute_review_notes" (
  "id"           TEXT NOT NULL,
  "dispute_id"   TEXT NOT NULL,
  "author_id"    TEXT,
  "author_label" TEXT NOT NULL,
  "body"         VARCHAR(2000) NOT NULL,
  "created_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "dispute_review_notes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "dispute_review_notes_dispute_id_fkey"
    FOREIGN KEY ("dispute_id") REFERENCES "disputes" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "dispute_review_notes_author_id_fkey"
    FOREIGN KEY ("author_id") REFERENCES "users" ("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "dispute_review_notes_dispute_id_created_at_idx"
  ON "dispute_review_notes" ("dispute_id", "created_at" DESC);

CREATE INDEX "dispute_review_notes_author_id_idx"
  ON "dispute_review_notes" ("author_id");
