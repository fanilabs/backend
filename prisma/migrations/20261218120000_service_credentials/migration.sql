-- Issue #842: admin-issued, scoped, expiring, individually revocable machine
-- credentials. Only the SHA-256 hash of the secret is stored.

-- CreateTable
CREATE TABLE "service_credentials" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "token_hash" TEXT NOT NULL,
    "scopes" TEXT[],
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_credentials_token_hash_key" ON "service_credentials"("token_hash");

-- CreateIndex
CREATE INDEX "service_credentials_created_by_id_idx" ON "service_credentials"("created_by_id");

-- AddForeignKey
ALTER TABLE "service_credentials" ADD CONSTRAINT "service_credentials_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
