import type { AdminUnitOfWork, DisputeAssignment } from '../domain/index.js';
import {
  DisputeAssignmentConflictError,
  DisputeNotFoundError,
  InvalidDisputeAssigneeError,
} from '../domain/index.js';

export interface AssignDisputeDeps {
  unitOfWork: AdminUnitOfWork;
}

export interface AssignDisputeInput {
  actorId: string;
  chainDeliveryId: bigint;
  /** `null` clears the assignment. */
  assigneeId: string | null;
  /** The `assignmentVersion` the caller last read. The write only applies if
   * it still matches, so a reassignment made from a stale view is rejected
   * instead of silently overwriting the newer one. */
  expectedVersion: number;
}

/**
 * Sets or clears a dispute's assignee.
 *
 * A successful call writes an `AuditLog` row in the same `AdminUnitOfWork`
 * as the assignment change, so the two commit or roll back together. Note
 * that a rejected call (404, 400, 409) throws and therefore rolls back, so
 * it leaves no audit row. The conditional write in
 * `DisputeAssignmentRepository.assign` is the actual concurrency guard; the
 * pre-read only distinguishes 404 from 409 and validates the assignee.
 */
export function createAssignDisputeUseCase(deps: AssignDisputeDeps) {
  return async function assignDispute(input: AssignDisputeInput): Promise<DisputeAssignment> {
    return deps.unitOfWork.run(
      async ({ userRoleRepository, auditLogRepository, disputeAssignmentRepository }) => {
        const current = await disputeAssignmentRepository.findByChainDeliveryId(
          input.chainDeliveryId,
        );
        if (!current) throw new DisputeNotFoundError();

        if (input.assigneeId !== null) {
          const assignee = await userRoleRepository.findById(input.assigneeId);
          if (!assignee || assignee.role !== 'ADMIN') {
            throw new InvalidDisputeAssigneeError();
          }
        }

        const applied = await disputeAssignmentRepository.assign({
          chainDeliveryId: input.chainDeliveryId,
          assigneeId: input.assigneeId,
          expectedVersion: input.expectedVersion,
        });
        if (!applied) throw new DisputeAssignmentConflictError();

        const actor = await userRoleRepository.findById(input.actorId);
        await auditLogRepository.record({
          actorId: input.actorId,
          actorLabel: actor?.email ?? input.actorId,
          action: 'dispute.assignee_updated',
          entityType: 'Dispute',
          entityId: input.chainDeliveryId.toString(),
          metadata: {
            previousAssigneeId: current.assigneeId,
            newAssigneeId: input.assigneeId,
            assignmentVersion: input.expectedVersion + 1,
          },
        });

        return {
          chainDeliveryId: input.chainDeliveryId,
          assigneeId: input.assigneeId,
          assignmentVersion: input.expectedVersion + 1,
        };
      },
    );
  };
}
