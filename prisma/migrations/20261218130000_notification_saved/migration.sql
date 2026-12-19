-- Recipient-owned saved (bookmark) flag for notifications (#810).
-- Defaults to false so existing rows are unsaved; independent of read_at and status.

ALTER TABLE "notifications" ADD COLUMN "saved" BOOLEAN NOT NULL DEFAULT false;
