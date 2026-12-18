import type { Prisma } from '@prisma/client';
import type { DisputeReviewDeadlineRepository } from '../domain/index.js';
import { toDisputeReviewItem } from './prisma-dispute-review-reader.js';

/** Takes a `Prisma.TransactionClient` so it can run inside
 * `AdminDisputeUnitOfWork` (#276) alongside the audit-log insert. */
export function createPrismaDisputeReviewDeadlineRepository(
  prisma: Prisma.TransactionClient,
): DisputeReviewDeadlineRepository {
  return {
    async findReviewItem(chainDeliveryId) {
      const dispute = await prisma.dispute.findUnique({
        where: { chainDeliveryId },
        include: { _count: { select: { evidence: true } } },
      });
      return dispute ? toDisputeReviewItem(dispute) : null;
    },

    async setReviewDueAt(chainDeliveryId, reviewDueAt) {
      await prisma.dispute.update({ where: { chainDeliveryId }, data: { reviewDueAt } });
    },
  };
}
