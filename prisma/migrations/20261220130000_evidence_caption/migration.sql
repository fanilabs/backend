-- Issue #865: optional participant-provided caption for evidence items.
-- Nullable so existing evidence rows remain readable.

ALTER TABLE "evidence" ADD COLUMN "caption" VARCHAR(500);
