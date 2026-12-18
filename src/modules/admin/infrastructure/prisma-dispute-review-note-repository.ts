import type { PrismaClient } from '@prisma/client';
import type { DisputeReviewNoteRepository } from '../domain/index.js';

export function createPrismaDisputeReviewNoteRepository(
  prisma: PrismaClient,
): DisputeReviewNoteRepository {
  return {
    async add(input) {
      const dispute = await prisma.dispute.findUnique({
        where: { chainDeliveryId: input.chainDeliveryId },
        select: { id: true },
      });
      if (!dispute) return null;

      const record = await prisma.disputeReviewNote.create({
        data: {
          disputeId: dispute.id,
          authorId: input.authorId,
          authorLabel: input.authorLabel,
          body: input.body,
        },
      });
      return {
        id: record.id,
        chainDeliveryId: input.chainDeliveryId,
        authorId: record.authorId,
        authorLabel: record.authorLabel,
        body: record.body,
        createdAt: record.createdAt,
      };
    },
  };
}
