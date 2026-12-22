import type { PrismaClient } from '@prisma/client';
import { decimalToBigInt } from '../../../shared/database/index.js';
import type { AnalyticsReader } from '../domain/index.js';

/**
 * Reads `deliveries`/`escrows`/`disputes`/`driver_profiles` directly — see
 * `domain/ports.ts`'s `AnalyticsReader` header comment for why that's this
 * module's whole job, not a boundary violation the way it would be
 * elsewhere. Every query is a read-only `count`/`groupBy`.
 */
export function createPrismaAnalyticsReader(prisma: PrismaClient): AnalyticsReader {
  return {
    async getGmvByToken() {
      const grouped = await prisma.escrow.groupBy({
        by: ['token'],
        where: { status: 'RELEASED', isVerified: true },
        _sum: { amount: true },
        _count: { _all: true },
        orderBy: [{ token: 'asc' }],
      });
      return grouped
        .slice()
        .sort((a, b) => a.token.localeCompare(b.token))
        .map((row) => ({
          token: row.token,
          releasedAmount: row._sum.amount === null ? 0n : decimalToBigInt(row._sum.amount),
          releasedCount: row._count._all,
        }));
    },

    async getDeliveryFunnelCounts(window) {
      const cohort = window?.from || window?.to ? { createdAtChain: { ...(window?.from && { gte: window.from }), ...(window?.to && { lt: window.to }) } } : {};
      const [totalDeliveries, deliveredCount, disputedCount] = await Promise.all([
        prisma.delivery.count({ where: cohort }),
        prisma.delivery.count({ where: { ...cohort, status: 'DELIVERED' } }),
        // One `disputes` row per `chainDeliveryId` — every delivery ever
        // disputed, not a snapshot of deliveries currently `DISPUTED`
        // (see get-dispute-rate.ts's header comment for why that would
        // undercount).
        prisma.dispute.count({ where: { delivery: cohort } }),
      ]);
      return { totalDeliveries, deliveredCount, disputedCount };
    },

    async getDriverTierCounts() {
      const grouped = await prisma.driverProfile.groupBy({
        by: ['tier'],
        _count: { _all: true },
      });
      const counts = { bronze: 0, silver: 0, gold: 0 };
      for (const row of grouped) {
        if (row.tier === 'BRONZE') counts.bronze = row._count._all;
        else if (row.tier === 'SILVER') counts.silver = row._count._all;
        else if (row.tier === 'GOLD') counts.gold = row._count._all;
      }
      return counts;
    },

    async getFundingDelayReport() {
      // Join delivery (shipment) chain creation time to escrow creation time.
      // Unfunded shipments have no escrow row and are reported separately.
      const rows = await prisma.$queryRaw<Array<{
        chainDeliveryId: bigint;
        deliveryCreatedAt: Date;
        escrowCreatedAt: Date | null;
        fundingDelaySeconds: number | null;
      }>>`
        SELECT
          d.chain_delivery_id AS "chainDeliveryId",
          d.created_at_chain AS "deliveryCreatedAt",
          e.created_at_chain AS "escrowCreatedAt",
          CASE
            WHEN e.created_at_chain IS NULL THEN NULL
            ELSE GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (e.created_at_chain - d.created_at_chain))))::float8
          END AS "fundingDelaySeconds"
        FROM deliveries d
        LEFT JOIN escrows e ON e.chain_delivery_id = d.chain_delivery_id
        ORDER BY d.created_at_chain ASC, d.chain_delivery_id ASC
      `;
      return rows;
    },
  };
}
