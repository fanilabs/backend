import type { AdminDisputeUnitOfWork, DisputeReviewItem } from '../domain/index.js';
import { DisputeNotFoundError } from '../domain/index.js';

export interface SetDisputeReviewDueDeps {
  unitOfWork: AdminDisputeUnitOfWork;
}

export interface SetDisputeReviewDueInput {
  actorId: string;
  chainDeliveryId: bigint;
  /** `null` clears the deadline. */
  reviewDueAt: Date | null;
}

/**
 * Sets or clears the internal review due time on one dispute. The deadline
 * is for administrators only; participants never see it.
 *
 * Every call writes an `AuditLog` row (`dispute.review_due_updated`), with
 * the previous and new values in its metadata. The write and the audit row
 * run in one `AdminDisputeUnitOfWork`, so a deadline cannot change without
 * a record of who changed it (#276).
 *
 * Throws {@link DisputeNotFoundError} when no dispute has that
 * `chainDeliveryId`.
 */
export function createSetDisputeReviewDueUseCase(deps: SetDisputeReviewDueDeps) {
  return async function setDisputeReviewDue(
    input: SetDisputeReviewDueInput,
  ): Promise<DisputeReviewItem> {
    return deps.unitOfWork.run(
      async ({ disputeReviewDeadlineRepository, userRoleRepository, auditLogRepository }) => {
        const existing = await disputeReviewDeadlineRepository.findReviewItem(
          input.chainDeliveryId,
        );
        if (!existing) throw new DisputeNotFoundError();

        await disputeReviewDeadlineRepository.setReviewDueAt(
          input.chainDeliveryId,
          input.reviewDueAt,
        );

        const actor = await userRoleRepository.findById(input.actorId);
        await auditLogRepository.record({
          actorId: input.actorId,
          actorLabel: actor?.email ?? input.actorId,
          action: 'dispute.review_due_updated',
          entityType: 'Dispute',
          entityId: input.chainDeliveryId.toString(),
          metadata: {
            previousReviewDueAt: existing.reviewDueAt?.toISOString() ?? null,
            reviewDueAt: input.reviewDueAt?.toISOString() ?? null,
          },
        });

        return { ...existing, reviewDueAt: input.reviewDueAt };
      },
    );
  };
}
