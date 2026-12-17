import type { PrismaClient } from '@prisma/client';
import { decimalToBigInt } from '../../../shared/database/index.js';
import type {
  EscrowReconciliationReader,
  ReleasedEscrowFeeObservation,
  ReleasedEscrowFeeRange,
} from '../domain/index.js';

export function createPrismaEscrowReconciliationReader(
  prisma: PrismaClient,
): EscrowReconciliationReader {
  return {
    async listReleasedFeeObservations(range: ReleasedEscrowFeeRange) {
      const rows = await prisma.escrow.findMany({
        where: {
          status: 'RELEASED',
          releasedAt: {
            not: null,
            ...(range.releasedFrom !== undefined && { gte: range.releasedFrom }),
            ...(range.releasedBefore !== undefined && { lt: range.releasedBefore }),
          },
        },
        select: { token: true, releasedAt: true, platformFee: true },
        orderBy: [{ releasedAt: 'asc' }, { id: 'asc' }],
      });

      return rows.map(
        (row): ReleasedEscrowFeeObservation => ({
          token: row.token,
          // `releasedAt` is constrained non-null above.
          releasedAt: row.releasedAt as Date,
          platformFee: row.platformFee === null ? null : decimalToBigInt(row.platformFee),
        }),
      );
    },
  };
}
