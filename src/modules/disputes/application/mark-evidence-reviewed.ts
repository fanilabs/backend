import type { DisputeRepository, Evidence, EvidenceRepository } from '../domain/index.js';
import {
  DisputeNotFoundError,
  EvidenceAlreadyReviewedError,
  EvidenceNotFoundError,
  ForbiddenEvidenceReviewError,
} from '../domain/index.js';

export interface MarkEvidenceReviewedDeps {
  disputeRepository: DisputeRepository;
  evidenceRepository: EvidenceRepository;
}

export interface MarkEvidenceReviewedInput {
  chainDeliveryId: bigint;
  evidenceId: string;
  reviewerId: string;
}

export interface MarkEvidenceReviewedResult {
  evidence: Evidence;
}

/**
 * Marks a single evidence item as reviewed by the dispute's assigned reviewer.
 * Private reviewer state: only the assignee may mark, and the state is not
 * exposed on participant-facing reads. New uploads remain pending (reviewedAt null).
 */
export function createMarkEvidenceReviewedUseCase(deps: MarkEvidenceReviewedDeps) {
  return async function markEvidenceReviewed(
    input: MarkEvidenceReviewedInput,
  ): Promise<MarkEvidenceReviewedResult> {
    const dispute = await deps.disputeRepository.findByChainDeliveryId(input.chainDeliveryId);
    if (!dispute) throw new DisputeNotFoundError();

    // Assignment is stored on the Dispute row (assigneeId). Only that reviewer may mark.
    const assigneeId = (dispute as unknown as { assigneeId?: string | null }).assigneeId ?? null;
    if (!assigneeId || assigneeId !== input.reviewerId) {
      throw new ForbiddenEvidenceReviewError();
    }

    const evidence = await deps.evidenceRepository.findById(input.evidenceId);
    if (!evidence || evidence.disputeId !== dispute.id) {
      throw new EvidenceNotFoundError();
    }
    if (evidence.reviewedAt) {
      throw new EvidenceAlreadyReviewedError();
    }

    const updated = await deps.evidenceRepository.markReviewed({
      evidenceId: input.evidenceId,
      reviewerId: input.reviewerId,
      reviewedAt: new Date(),
    });
    if (!updated) throw new EvidenceNotFoundError();
    if (!updated.reviewedAt) {
      // raced with another reviewer action; treat as already reviewed
      throw new EvidenceAlreadyReviewedError();
    }
    return { evidence: updated };
  };
}
