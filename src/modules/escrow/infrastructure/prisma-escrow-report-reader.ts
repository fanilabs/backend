import type { PrismaClient } from '@prisma/client';
import { decimalToBigInt } from '../../../shared/database/index.js';
import type { DisputedBalanceRow, EscrowReportReader } from '../domain/index.js';

export function createPrismaEscrowReportReader(prisma: PrismaClient): EscrowReportReader {
  return {
    async getDisputedBalances() {
      // `PAUSED` is the read-model state a dispute puts an escrow into
      // (see sync-escrow-from-event.ts); resolution moves it to RELEASED or
      // REFUNDED, so PAUSED rows are exactly the currently disputed balances.
      const grouped = await prisma.escrow.groupBy({
        by: ['disputedBy', 'token'],
        where: { status: 'PAUSED' },
        _sum: { amount: true },
        _count: { _all: true },
      });
      return grouped.map(
        (row): DisputedBalanceRow => ({
          disputedBy: row.disputedBy,
          token: row.token,
          disputedAmount: row._sum.amount === null ? 0n : decimalToBigInt(row._sum.amount),
          disputedCount: row._count._all,
        }),
      );
    },
  };
}
