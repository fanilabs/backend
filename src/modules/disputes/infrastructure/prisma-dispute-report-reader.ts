import type { PrismaClient } from '@prisma/client';
import type { DisputeReportReader, DisputeResolutionMonth } from '../application/dispute-reports.js';

export function createPrismaDisputeReportReader(prisma: PrismaClient): DisputeReportReader {
  return {
    listWithoutEvidence({ limit, offset }) {
      return prisma.dispute.findMany({
        where: { status: 'OPEN', evidence: { none: {} } },
        select: { id: true, chainDeliveryId: true, raisedAt: true },
        orderBy: [{ raisedAt: 'asc' }, { chainDeliveryId: 'asc' }],
        skip: offset,
        take: limit,
      });
    },
    summarizeResolutionTimes() {
      // Prisma stores these TIMESTAMP(3) columns as UTC wall-clock values.
      return prisma.$queryRaw<DisputeResolutionMonth[]>`
        SELECT
          to_char(date_trunc('month', raised_at), 'YYYY-MM') AS "openingMonth",
          count(*)::double precision AS "sampleCount",
          (avg(extract(epoch FROM (resolved_at - raised_at))) * 1000)::double precision
            AS "averageResolutionMs"
        FROM disputes
        WHERE status IN ('RESOLVED_REFUND', 'RESOLVED_PAYOUT', 'SPLIT')
          AND resolved_at IS NOT NULL
        GROUP BY date_trunc('month', raised_at)
        ORDER BY date_trunc('month', raised_at)
      `;
    },
  };
}
