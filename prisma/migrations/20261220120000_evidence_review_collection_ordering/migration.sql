-- AlterTable
ALTER TABLE "evidence" ADD COLUMN "collected_at" TIMESTAMP(3),
ADD COLUMN "reviewed_at" TIMESTAMP(3),
ADD COLUMN "reviewed_by_user_id" TEXT;

-- CreateIndex
CREATE INDEX "evidence_dispute_id_created_at_id_idx" ON "evidence"("dispute_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "evidence_reviewed_by_user_id_idx" ON "evidence"("reviewed_by_user_id");

-- AddForeignKey
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
