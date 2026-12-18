-- Issue #827: optional per-user preferred language (canonical BCP 47 tag).
-- NULL means the user has no stored preference.
ALTER TABLE "users" ADD COLUMN "preferred_language" VARCHAR(35);
