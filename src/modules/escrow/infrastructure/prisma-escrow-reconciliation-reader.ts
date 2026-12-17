import type { PrismaClient } from '@prisma/client';
import { decimalToBigInt } from '../../../shared/database/index.js';
import type {
  Escrow,
  EscrowReconciliationReader,
  RefundedEscrowPageRequest,
  ReleasedEscrowFeeObservation,
  ReleasedEscrowFeeRange,
  SettledEscrowTiming,
  UnfundedDeliveryPageRequest,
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

    async listSettledEscrowTimings(): Promise<SettledEscrowTiming[]> {
      const rows = await prisma.escrow.findMany({
        where: {
          OR: [
            { status: 'RELEASED', releasedAt: { not: null } },
            { status: 'REFUNDED', refundedAt: { not: null } },
          ],
        },
        select: { status: true, createdAtChain: true, releasedAt: true, refundedAt: true },
      });

      return rows.flatMap((row): SettledEscrowTiming[] => {
        const settledAt = row.status === 'RELEASED' ? row.releasedAt : row.refundedAt;
        if (settledAt === null) return [];
        return [
          {
            outcome: row.status === 'RELEASED' ? 'RELEASED' : 'REFUNDED',
            createdAtChain: row.createdAtChain,
            settledAt,
          },
        ];
      });
    },

    async listDeliveryIdsWithoutEscrow(request: UnfundedDeliveryPageRequest): Promise<bigint[]> {
      const { after, limit } = request;
      const rows = await prisma.delivery.findMany({
        where: {
          escrow: { is: null },
          ...(after !== undefined && { chainDeliveryId: { gt: after } }),
        },
        select: { chainDeliveryId: true },
        orderBy: { chainDeliveryId: 'asc' },
        take: limit,
      });
      return rows.map((row) => row.chainDeliveryId);
    },
  };
}
