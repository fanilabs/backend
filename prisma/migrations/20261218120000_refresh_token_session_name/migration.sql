-- Issue #836: user-visible, owner-chosen name for a sign-in session.
-- Nullable: sessions created before this migration (and sessions the owner
-- has not named) have no name. Renaming never touches expires_at or
-- revoked_at, so token validity is unaffected.

ALTER TABLE "refresh_tokens" ADD COLUMN "name" VARCHAR(100);
