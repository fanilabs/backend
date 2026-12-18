-- Single-use account recovery codes (issue #837). Only the hash is stored.
-- Regenerating a set deletes the user's existing rows in the same transaction.

CREATE TABLE "recovery_codes" (
  "id"         TEXT NOT NULL,
  "user_id"    TEXT NOT NULL,
  "code_hash"  TEXT NOT NULL,
  "used_at"    TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "recovery_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "recovery_codes_code_hash_key" ON "recovery_codes" ("code_hash");
CREATE INDEX "recovery_codes_user_id_idx" ON "recovery_codes" ("user_id");

ALTER TABLE "recovery_codes" ADD CONSTRAINT "recovery_codes_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
