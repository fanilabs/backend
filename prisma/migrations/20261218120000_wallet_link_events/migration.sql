-- Issue #824: append-only wallet link/unlink history. No FK to wallet_addresses
-- so events survive the removal of the wallet row they describe.

CREATE TYPE "wallet_link_action" AS ENUM ('LINKED', 'UNLINKED');

CREATE TABLE "wallet_link_events" (
  "id"         TEXT NOT NULL,
  "user_id"    TEXT NOT NULL,
  "wallet_id"  TEXT NOT NULL,
  "address"    TEXT NOT NULL,
  "action"     "wallet_link_action" NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "wallet_link_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "wallet_link_events_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "wallet_link_events_user_id_created_at_idx"
  ON "wallet_link_events" ("user_id", "created_at");
