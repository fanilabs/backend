import { describe, expect, it } from 'vitest';
import { createMarkEvidenceReviewedUseCase } from './mark-evidence-reviewed.js';
import { buildDispute, buildEvidence, createInMemoryDisputeRepository, createInMemoryEvidenceRepository } from './__fixtures__/fakes.js';
import { EvidenceAlreadyReviewedError, EvidenceNotFoundError, ForbiddenEvidenceReviewError } from '../domain/index.js';

function setup() {
  const disputeRepository = createInMemoryDisputeRepository();
  const evidenceRepository = createInMemoryEvidenceRepository();
  const useCase = createMarkEvidenceReviewedUseCase({ disputeRepository, evidenceRepository });
  return { disputeRepository, evidenceRepository, useCase };
}

describe('markEvidenceReviewed', () => {
  it('allows assigned reviewer to mark evidence reviewed and records review time', async () => {
    const { disputeRepository, evidenceRepository, useCase } = setup();
    const dispute = buildDispute({ chainDeliveryId: 1n, assigneeId: 'reviewer-1' as any });
    disputeRepository.seed(dispute);
    const ev = buildEvidence({ id: '11111111-1111-1111-1111-111111111111', disputeId: dispute.id, reviewedAt: null });
    evidenceRepository.seed(ev);

    const res = await useCase({ chainDeliveryId: 1n, evidenceId: ev.id, reviewerId: 'reviewer-1' });
    expect(res.evidence.reviewedAt).toBeInstanceOf(Date);
    expect(res.evidence.reviewedByUserId).toBe('reviewer-1');
  });

  it('rejects non-assigned reviewer', async () => {
    const { disputeRepository, evidenceRepository, useCase } = setup();
    const dispute = buildDispute({ chainDeliveryId: 2n, assigneeId: 'reviewer-1' as any });
    disputeRepository.seed(dispute);
    const ev = buildEvidence({ id: '22222222-2222-2222-2222-222222222222', disputeId: dispute.id });
    evidenceRepository.seed(ev);

    await expect(useCase({ chainDeliveryId: 2n, evidenceId: ev.id, reviewerId: 'other' })).rejects.toBeInstanceOf(ForbiddenEvidenceReviewError);
  });

  it('rejects already reviewed evidence', async () => {
    const { disputeRepository, evidenceRepository, useCase } = setup();
    const dispute = buildDispute({ chainDeliveryId: 3n, assigneeId: 'reviewer-1' as any });
    disputeRepository.seed(dispute);
    const ev = buildEvidence({ id: '33333333-3333-3333-3333-333333333333', disputeId: dispute.id, reviewedAt: new Date('2026-01-01T00:00:00Z') });
    evidenceRepository.seed(ev);

    await expect(useCase({ chainDeliveryId: 3n, evidenceId: ev.id, reviewerId: 'reviewer-1' })).rejects.toBeInstanceOf(EvidenceAlreadyReviewedError);
  });

  it('throws when evidence not in dispute', async () => {
    const { disputeRepository, useCase } = setup();
    const dispute = buildDispute({ chainDeliveryId: 4n, assigneeId: 'reviewer-1' as any });
    disputeRepository.seed(dispute);
    await expect(useCase({ chainDeliveryId: 4n, evidenceId: '44444444-4444-4444-4444-444444444444', reviewerId: 'reviewer-1' })).rejects.toBeInstanceOf(EvidenceNotFoundError);
  });
});
