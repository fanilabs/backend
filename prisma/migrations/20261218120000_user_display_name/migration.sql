-- AlterTable
-- Additive and nullable: existing rows stay NULL, which means "unset".
ALTER TABLE "users" ADD COLUMN "display_name" VARCHAR(100);
