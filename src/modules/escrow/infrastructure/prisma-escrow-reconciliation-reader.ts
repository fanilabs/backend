import type { PrismaClient } from '@prisma/client';
import { decimalToBigInt } from '../../../shared/database/index.js';
import type {
  Escrow,
  EscrowReconciliationReader,
  RefundedEscrowPageRequest,
  ReleasedEscrowFeeObservation,
  ReleasedEscrowFeeRange,
} from '../domain/index.js';
import { toDomain } from './prisma-escrow-repository.js';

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

    async listRefundedEscrows(request: RefundedEscrowPageRequest): Promise<Escrow[]> {
      const { after, limit } = request;
      const rows = await prisma.escrow.findMany({
        where: {
          status: 'REFUNDED',
          refundedAt: { not: null },
          ...(after !== undefined && {
            OR: [
              { refundedAt: { gt: after.refundedAt } },
              { refundedAt: after.refundedAt, id: { gt: after.id } },
            ],
          }),
        },
        orderBy: [{ refundedAt: 'asc' }, { id: 'asc' }],
        take: limit,
      });
      return rows.map(toDomain);
    },
  };
}
