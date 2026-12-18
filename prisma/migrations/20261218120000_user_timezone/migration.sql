-- Account timezone preference for local-time reporting (IANA name, e.g. "Africa/Lagos").
-- Nullable: existing users have no timezone until they set one.

ALTER TABLE "users" ADD COLUMN "timezone" VARCHAR(64);
