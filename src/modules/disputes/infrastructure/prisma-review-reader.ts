import type { EvidenceQueueReader } from '../application/list-disputes-awaiting-evidence.js';
import type { DisputeJournalReader } from '../application/get-dispute-journal.js';
import type { PrismaClient } from '@prisma/client';
import type { ResolutionTimeReader } from '../application/get-resolution-times.js';
import type { EvidenceConfirmationReconciliationReader } from '../application/get-evidence-confirmation-reconciliation.js';
import type { EvidenceContentTypeSummaryReader } from '../application/get-evidence-content-type-summary.js';

export function createPrismaDisputeReviewReader(
  prisma: PrismaClient,
): ResolutionTimeReader & EvidenceQueueReader & DisputeJournalReader & EvidenceConfirmationReconciliationReader & EvidenceContentTypeSummaryReader {
  return {
    findJournal(chainDeliveryId) {
      return prisma.dispute.findUnique({
        where: { chainDeliveryId },
        select: {
          raisedAt: true,
          resolvedAt: true,
          evidence: {
            orderBy: { id: 'asc' },
            select: { id: true, createdAt: true },
          },
        },
      });
    },

    listDisputesAwaitingEvidence() {
      return prisma.dispute.findMany({
        where: { status: 'OPEN', evidence: { none: {} } },
        orderBy: [{ raisedAt: 'asc' }, { chainDeliveryId: 'asc' }],
        select: { chainDeliveryId: true, raisedAt: true },
      });
    },

    getResolutionTimes() {
      // Prisma stores these timestamps as UTC in PostgreSQL timestamp columns.
      return prisma.$queryRaw`
        SELECT to_char(date_trunc('month', raised_at), 'YYYY-MM') AS "openingMonth",
               count(*) AS "sampleCount",
               (avg(extract(epoch FROM (resolved_at - raised_at))) * 1000)::float8
                 AS "averageResolutionTimeMs"
        FROM disputes
        WHERE status <> 'OPEN' AND resolved_at IS NOT NULL
        GROUP BY date_trunc('month', raised_at)
        ORDER BY date_trunc('month', raised_at)
      `;
    },

    async listCasesWithEvidence() {
      const rows = await prisma.dispute.findMany({
        where: { evidence: { some: {} } },
        select: {
          id: true,
          chainDeliveryId: true,
          evidence: { select: { hash: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
        },
        orderBy: [{ raisedAt: 'asc' }, { chainDeliveryId: 'asc' }],
      });
      return rows.map((row) => ({
        disputeId: row.id,
        chainDeliveryId: row.chainDeliveryId,
        evidenceHashes: row.evidence.map((e) => e.hash),
      }));
    },

    async countByContentType() {
      const rows = await prisma.evidence.groupBy({
        by: ['contentType'],
        _count: { _all: true },
        orderBy: { contentType: 'asc' },
      });
      return rows.map((row) => ({ contentType: row.contentType, count: row._count._all }));
    },
  };
}
