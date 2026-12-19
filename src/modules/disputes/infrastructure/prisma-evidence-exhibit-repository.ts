import { Prisma, type PrismaClient } from '@prisma/client';
import type { EvidenceExhibitItem, EvidenceExhibitRepository } from '../domain/index.js';

export function createPrismaEvidenceExhibitRepository(
  prisma: PrismaClient,
): EvidenceExhibitRepository {
  return {
    async findItemsByIds(evidenceIds: string[]): Promise<EvidenceExhibitItem[]> {
      if (evidenceIds.length === 0) return [];
      return prisma.$queryRaw<EvidenceExhibitItem[]>`
        SELECT
          id AS "evidenceId",
          dispute_id AS "disputeId",
          hash,
          content_type AS "contentType",
          uploaded_by AS "uploadedBy",
          created_at AS "createdAt",
          exhibit_name AS "exhibitName"
        FROM evidence
        WHERE id IN (${Prisma.join(evidenceIds)})
      `;
    },

    async assignExhibit(evidenceIds: string[], exhibitName: string): Promise<void> {
      if (evidenceIds.length === 0) return;
      await prisma.$executeRaw`
        UPDATE evidence
        SET exhibit_name = ${exhibitName}
        WHERE id IN (${Prisma.join(evidenceIds)})
      `;
    },

    async listExhibitsByDisputeId(disputeId: string): Promise<EvidenceExhibitItem[]> {
      return prisma.$queryRaw<EvidenceExhibitItem[]>`
        SELECT
          id AS "evidenceId",
          dispute_id AS "disputeId",
          hash,
          content_type AS "contentType",
          uploaded_by AS "uploadedBy",
          created_at AS "createdAt",
          exhibit_name AS "exhibitName"
        FROM evidence
        WHERE dispute_id = ${disputeId}
          AND exhibit_name IS NOT NULL
        ORDER BY exhibit_name ASC, created_at ASC, id ASC
      `;
    },
  };
}
