import type { Prisma } from '@prisma/client';
import type { DisputeAssignmentRepository } from '../domain/index.js';

/** Takes a `Prisma.TransactionClient` (or the root `PrismaClient`) so it can
 * run standalone or inside `AdminUnitOfWork` (#276), like the other admin
 * Prisma adapters. */
export function createPrismaDisputeAssignmentRepository(
  prisma: Prisma.TransactionClient,
): DisputeAssignmentRepository {
  return {
    async findByChainDeliveryId(chainDeliveryId) {
      const dispute = await prisma.dispute.findUnique({
        where: { chainDeliveryId },
        select: { chainDeliveryId: true, assigneeId: true, assignmentVersion: true },
      });
      return dispute;
    },

    async assign({ chainDeliveryId, assigneeId, expectedVersion }) {
      // The version check is part of the UPDATE's WHERE clause, so the
      // compare-and-set is a single statement: a concurrent writer that got
      // there first makes this match zero rows instead of being overwritten.
      const result = await prisma.dispute.updateMany({
        where: { chainDeliveryId, assignmentVersion: expectedVersion },
        data: { assigneeId, assignmentVersion: { increment: 1 } },
      });
      return result.count === 1;
    },
  };
}
