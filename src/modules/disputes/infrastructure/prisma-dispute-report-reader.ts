import type { PrismaClient } from '@prisma/client';
import type { DisputeAwardCounts, DisputeReportReader, DisputeResolutionMonth } from '../application/dispute-reports.js';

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
    async countAwards() {
      const [counts] = await prisma.$queryRaw<[DisputeAwardCounts]>`
        SELECT
          (count(*) FILTER (WHERE sender_share_bps = 10000))::double precision AS "fullSender",
          (count(*) FILTER (WHERE sender_share_bps BETWEEN 1 AND 9999))::double precision AS split,
          (count(*) FILTER (WHERE sender_share_bps = 0))::double precision AS "zeroSender",
          (count(*) FILTER (
            WHERE sender_share_bps IS NULL OR sender_share_bps NOT BETWEEN 0 AND 10000
          ))::double precision AS unknown
        FROM disputes
        WHERE status IN ('RESOLVED_REFUND', 'RESOLVED_PAYOUT', 'SPLIT')
      `;
      return counts;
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
