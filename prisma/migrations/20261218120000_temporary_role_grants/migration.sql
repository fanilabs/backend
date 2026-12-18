-- Scheduled role expiry: an admin grants a temporary role that reverts to
-- `fallback_role` at `expires_at`. See TemporaryRoleGrant in schema.prisma.

CREATE TYPE "temporary_role_grant_status" AS ENUM ('ACTIVE', 'EXPIRED', 'SUPERSEDED');

CREATE TABLE "temporary_role_grants" (
  "id"            TEXT NOT NULL,
  "user_id"       TEXT NOT NULL,
  "role"          "user_role" NOT NULL,
  "fallback_role" "user_role" NOT NULL,
  "expires_at"    TIMESTAMP(3) NOT NULL,
  "status"        "temporary_role_grant_status" NOT NULL DEFAULT 'ACTIVE',
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ended_at"      TIMESTAMP(3),

  CONSTRAINT "temporary_role_grants_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "temporary_role_grants_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "temporary_role_grants_status_expires_at_idx"
  ON "temporary_role_grants" ("status", "expires_at");

CREATE INDEX "temporary_role_grants_user_id_idx"
  ON "temporary_role_grants" ("user_id");

-- At most one ACTIVE grant per user (partial index; not expressible in the Prisma schema).
CREATE UNIQUE INDEX "temporary_role_grants_one_active_per_user"
  ON "temporary_role_grants" ("user_id")
  WHERE "status" = 'ACTIVE';
