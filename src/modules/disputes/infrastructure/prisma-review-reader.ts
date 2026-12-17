import type { PrismaClient } from '@prisma/client';
import type { ResolutionTimeReader } from '../application/get-resolution-times.js';

export function createPrismaDisputeReviewReader(prisma: PrismaClient): ResolutionTimeReader {
  return {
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
  };
}
