ALTER TABLE "evidence" ADD COLUMN "exhibit_name" VARCHAR(120);
CREATE INDEX "evidence_dispute_id_exhibit_name_idx" ON "evidence"("dispute_id", "exhibit_name");
