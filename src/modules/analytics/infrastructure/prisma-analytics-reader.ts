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

    async getDisputeIncidenceByWeightBand() {
      // Fixed, explicit bands so zero-delivery/zero-dispute ranges are always returned.
      // Each delivery is counted once; disputed if any dispute row exists for it.
      const rows = await prisma.$queryRaw<Array<{
        band: string;
        minWeightGrams: number;
        maxWeightGrams: number | null;
        deliveryCount: bigint;
        disputedDeliveryCount: bigint;
      }>>`
        WITH bands(band, min_weight_grams, max_weight_grams, ord) AS (
          VALUES
            ('0-1000g', 0, 1000, 1),
            ('1001-5000g', 1001, 5000, 2),
            ('5001-20000g', 5001, 20000, 3),
            ('20001g+', 20001, NULL::int, 4)
        ),
        delivery_flags AS (
          SELECT
            d.chain_delivery_id,
            d.weight_grams,
            EXISTS (SELECT 1 FROM disputes di WHERE di.chain_delivery_id = d.chain_delivery_id) AS has_dispute
          FROM deliveries d
        )
        SELECT
          b.band AS "band",
          b.min_weight_grams AS "minWeightGrams",
          b.max_weight_grams AS "maxWeightGrams",
          COUNT(df.chain_delivery_id)::bigint AS "deliveryCount",
          COUNT(df.chain_delivery_id) FILTER (WHERE df.has_dispute)::bigint AS "disputedDeliveryCount"
        FROM bands b
        LEFT JOIN delivery_flags df
          ON df.weight_grams >= b.min_weight_grams
         AND (b.max_weight_grams IS NULL OR df.weight_grams <= b.max_weight_grams)
        GROUP BY b.band, b.min_weight_grams, b.max_weight_grams, b.ord
        ORDER BY b.ord ASC
      `;
      return rows.map((row) => ({
        band: row.band,
        minWeightGrams: Number(row.minWeightGrams),
        maxWeightGrams: row.maxWeightGrams === null ? null : Number(row.maxWeightGrams),
        deliveryCount: Number(row.deliveryCount),
        disputedDeliveryCount: Number(row.disputedDeliveryCount),
      }));
    },
  };
}
