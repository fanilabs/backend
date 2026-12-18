import type { PrismaClient } from '@prisma/client';
import type { ResolutionOutcomeReader } from '../domain/index.js';

export function createPrismaResolutionOutcomeReader(
  prisma: PrismaClient,
): ResolutionOutcomeReader {
  return {
    async listResolutionOutcomes() {
      // Only rows that name a resolver are fetched. The open-case filter is
      // applied again in the application layer.
      const rows = await prisma.dispute.findMany({
        where: { resolvedBy: { not: null } },
        select: { status: true, resolvedBy: true, senderShareBps: true },
      });
      return rows.map((row) => ({
        status: row.status,
        resolvedBy: row.resolvedBy,
        senderShareBps: row.senderShareBps,
      }));
    },
  };
}
