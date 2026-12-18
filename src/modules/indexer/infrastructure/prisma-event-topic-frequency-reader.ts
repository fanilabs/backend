import type { PrismaClient } from '@prisma/client';
import type { EventTopicFrequencyReader } from '../domain/index.js';

/**
 * Groups `blockchain_events` by contract and first topic segment. Prisma's
 * query builder cannot index a Postgres array (`topic[1]`), so this uses a
 * parameterized `$queryRaw`. Postgres arrays are 1-indexed and an empty array
 * yields NULL for `topic[1]`; the explicit `cardinality` check keeps the
 * no-topic case as a deliberate `null` bucket.
 */
export function createPrismaEventTopicFrequencyReader(
  prisma: PrismaClient,
): EventTopicFrequencyReader {
  return {
    async countByPrimaryTopic(filter) {
      const rows = await prisma.$queryRaw<
        { contractName: string; primaryTopic: string | null; count: bigint }[]
      >`
        SELECT
          contract_name AS "contractName",
          CASE WHEN cardinality(topic) = 0 THEN NULL ELSE topic[1] END AS "primaryTopic",
          COUNT(*) AS "count"
        FROM blockchain_events
        WHERE network = ${filter.network}
          AND ledger_seq >= ${BigInt(filter.fromLedger)}
          AND ledger_seq <= ${BigInt(filter.toLedger)}
        GROUP BY contract_name, "primaryTopic"
        ORDER BY contract_name ASC, "primaryTopic" ASC NULLS LAST
      `;
      return rows.map((row) => ({
        contractName: row.contractName,
        primaryTopic: row.primaryTopic,
        count: Number(row.count),
      }));
    },
  };
}
