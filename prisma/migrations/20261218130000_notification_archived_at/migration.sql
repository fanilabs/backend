-- AlterTable
-- Additive and nullable: existing rows stay NULL, which means "not archived".
ALTER TABLE "notifications" ADD COLUMN "archived_at" TIMESTAMP(3);
