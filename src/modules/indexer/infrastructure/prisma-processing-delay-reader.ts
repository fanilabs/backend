import type { PrismaClient } from '@prisma/client';
import type { ProcessingDelayReader } from '../domain/index.js';

export function createPrismaProcessingDelayReader(prisma: PrismaClient): ProcessingDelayReader {
  return {
    listEventTimings(filter) {
      return prisma.blockchainEvent.findMany({
        where: {
          network: filter.network,
          ...(filter.contractName !== undefined ? { contractName: filter.contractName } : {}),
        },
        select: {
          contractName: true,
          ingestedAt: true,
          processedAt: true,
        },
      });
    },
  };
}
