import type { PrismaClient } from '@prisma/client';
import type { AuditActivityByDayReader, AuditActionDayCountRow } from '../domain/ports.js';

/**
 * Groups `audit_logs` by UTC day. `created_at` is `TIMESTAMP(3)` without a
 * time zone and Prisma writes it in UTC, so `to_char` on the raw column yields
 * the UTC day regardless of the database session time zone. The bounds are
 * passed as ISO strings cast to `timestamp`, which drops the `Z` offset instead
 * of converting through the session time zone.
 */
export function createPrismaAuditActivityByDayReader(prisma: PrismaClient): AuditActivityByDayReader {
  return {
    async countByUtcDay({ from, to }) {
      const rows = await prisma.$queryRaw<AuditActionDayCountRow[]>`
        SELECT to_char(created_at, 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
        FROM audit_logs
        WHERE created_at >= ${from.toISOString()}::timestamp
          AND created_at < ${to.toISOString()}::timestamp
        GROUP BY 1
      `;
      return rows;
    },
  };
}
