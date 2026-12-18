import { Prisma, type PrismaClient } from '@prisma/client';
import { decimalToBigInt } from '../../../shared/database/index.js';
import type {
  AmountBand,
  DisputedBalanceRow,
  EscrowReportReader,
  PrincipalMovementQuery,
  PrincipalMovementRow,
  WalletEscrowRecord,
} from '../domain/index.js';

interface MovementSqlRow {
  day: string;
  token: string;
  direction: 'IN' | 'OUT';
  amount: string;
}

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

    async findEscrowsForWallet(address) {
      // Single query with an OR across the three participant columns, so an
      // escrow matching several roles is returned exactly once.
      const rows = await prisma.escrow.findMany({
        where: {
          OR: [
            { senderAddress: address },
            { recipientAddress: address },
            { driverAddress: address },
          ],
        },
        orderBy: [{ createdAtChain: 'asc' }, { chainDeliveryId: 'asc' }],
      });
      return rows.map(
        (row): WalletEscrowRecord => ({
          chainDeliveryId: row.chainDeliveryId,
          senderAddress: row.senderAddress,
          recipientAddress: row.recipientAddress,
          driverAddress: row.driverAddress,
          token: row.token,
          amount: decimalToBigInt(row.amount),
          status: row.status,
          createdAtChain: row.createdAtChain,
        }),
      );
    },

    async getPrincipalMovementsByDay(query: PrincipalMovementQuery) {
      const tokenClause =
        query.token === undefined ? Prisma.empty : Prisma.sql`AND token = ${query.token}`;
      const dayOf = (column: string) => Prisma.raw(`to_char(${column}, 'YYYY-MM-DD')`);

      // Three buckets of the same escrow rows: creation is principal in;
      // release and refund are principal out. `SUM(...)::text` keeps the sum
      // an exact integer string. Column names are the @map'd DB columns.
      const rows = await prisma.$queryRaw<MovementSqlRow[]>`
        SELECT ${dayOf('created_at_chain')} AS day, token, 'IN' AS direction,
               SUM(amount)::text AS amount
        FROM escrows
        WHERE created_at_chain >= ${query.from} AND created_at_chain < ${query.toExclusive}
          ${tokenClause}
        GROUP BY 1, 2
        UNION ALL
        SELECT ${dayOf('released_at')} AS day, token, 'OUT' AS direction,
               SUM(amount)::text AS amount
        FROM escrows
        WHERE released_at IS NOT NULL
          AND released_at >= ${query.from} AND released_at < ${query.toExclusive}
          ${tokenClause}
        GROUP BY 1, 2
        UNION ALL
        SELECT ${dayOf('refunded_at')} AS day, token, 'OUT' AS direction,
               SUM(amount)::text AS amount
        FROM escrows
        WHERE refunded_at IS NOT NULL
          AND refunded_at >= ${query.from} AND refunded_at < ${query.toExclusive}
          ${tokenClause}
        GROUP BY 1, 2
      `;
      return rows.map(
        (row): PrincipalMovementRow => ({
          day: row.day,
          token: row.token,
          direction: row.direction,
          amount: BigInt(row.amount),
        }),
      );
    },

    async countEscrowsByAmountBands(token, bands) {
      // One indexed count per band; band counts are capped by the request
      // schema, so this stays a small, fixed number of queries.
      return Promise.all(
        bands.map((band) =>
          prisma.escrow.count({
            where: {
              token,
              amount: {
                gte: band.lower.toString(),
                ...(band.upper !== null && { lt: band.upper.toString() }),
              },
            },
          }),
        ),
      );
    },
  };
}
