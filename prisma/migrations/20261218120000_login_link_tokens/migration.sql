-- Passwordless email sign-in: single-use, short-lived login links.
-- Only the SHA-256 hash of the raw token is persisted (token_hash).

CREATE TABLE "login_link_tokens" (
  "id"          TEXT NOT NULL,
  "user_id"     TEXT NOT NULL,
  "token_hash"  TEXT NOT NULL,
  "expires_at"  TIMESTAMP(3) NOT NULL,
  "consumed_at" TIMESTAMP(3),
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMP(3) NOT NULL,

  CONSTRAINT "login_link_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "login_link_tokens_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "login_link_tokens_token_hash_key" ON "login_link_tokens" ("token_hash");

CREATE INDEX "login_link_tokens_user_id_idx" ON "login_link_tokens" ("user_id");
