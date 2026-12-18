-- Issue #831: private per-user default pickup origin used to prefill new
-- shipments. Nullable, no default: existing users start with no preference.
-- Existing deliveries are untouched (they store their own origin).

ALTER TABLE "users" ADD COLUMN "default_origin" VARCHAR(200);
