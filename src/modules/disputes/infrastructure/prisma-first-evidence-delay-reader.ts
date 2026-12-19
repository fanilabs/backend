import type { PrismaClient } from '@prisma/client';
import type { FirstEvidenceDelayReader } from '../domain/index.js';

export function createPrismaFirstEvidenceDelayReader(
  prisma: PrismaClient,
): FirstEvidenceDelayReader {
  return {
    async listFirstEvidenceTimings() {
      const rows = await prisma.dispute.findMany({
        select: {
          raisedAt: true,
          evidence: {
            orderBy: { createdAt: 'asc' },
            take: 1,
            select: { createdAt: true },
          },
        },
      });
      return rows.map((row) => ({
        raisedAt: row.raisedAt,
        firstEvidenceAt: row.evidence[0]?.createdAt ?? null,
      }));
    },
  };
}
