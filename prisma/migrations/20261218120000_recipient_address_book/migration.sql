-- Private recipient address book (per-user saved destination wallets).
--
-- Intentionally separate from "wallet_addresses": a row here neither proves
-- control of the address nor links it to the account. Only the owner's
-- user_id is recorded; the same address may be saved by several users.

CREATE TABLE "recipient_addresses" (
  "id"         TEXT NOT NULL,
  "user_id"    TEXT NOT NULL,
  "label"      VARCHAR(64) NOT NULL,
  "address"    TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "recipient_addresses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "recipient_addresses_user_id_address_key"
    UNIQUE ("user_id", "address"),
  CONSTRAINT "recipient_addresses_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);
