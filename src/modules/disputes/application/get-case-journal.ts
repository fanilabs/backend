import type {
  Dispute,
  DisputeRepository,
  Evidence,
  EvidenceRepository,
} from '../domain/index.js';
import { DisputeNotFoundError } from '../domain/index.js';

export interface GetCaseJournalDeps {
  disputeRepository: DisputeRepository;
  evidenceRepository: EvidenceRepository;
}

export interface GetCaseJournalInput {
  chainDeliveryId: bigint;
}

export type CaseJournalEvent =
  | { type: 'DISPUTE_OPENED'; occurredAt: Date }
  | { type: 'EVIDENCE_SUBMITTED'; occurredAt: Date; evidenceId: string; hash: string }
  | { type: 'DISPUTE_RESOLVED'; occurredAt: Date; status: Dispute['status'] };

export interface GetCaseJournalResult {
  disputeId: string;
  chainDeliveryId: bigint;
  events: CaseJournalEvent[];
}

/**
 * Tie-break for events that share the same timestamp. Opening always comes
 * before evidence submitted at the same instant, and resolution comes last,
 * so the order of a simultaneous burst is the same on every read.
 */
const EVENT_RANK: Record<CaseJournalEvent['type'], number> = {
  DISPUTE_OPENED: 0,
  EVIDENCE_SUBMITTED: 1,
  DISPUTE_RESOLVED: 2,
};

function compareCaseJournalEvents(a: CaseJournalEvent, b: CaseJournalEvent): number {
  const timeDiff = a.occurredAt.getTime() - b.occurredAt.getTime();
  if (timeDiff !== 0) return timeDiff;

  const rankDiff = EVENT_RANK[a.type] - EVENT_RANK[b.type];
  if (rankDiff !== 0) return rankDiff;

  // Two evidence rows submitted at the same instant are ordered by their
  // immutable id, which keeps the sequence deterministic across reads.
  const idA = a.type === 'EVIDENCE_SUBMITTED' ? a.evidenceId : '';
  const idB = b.type === 'EVIDENCE_SUBMITTED' ? b.evidenceId : '';
  if (idA === idB) return 0;
  return idA < idB ? -1 : 1;
}

/**
 * Merges the opening, every evidence submission, and the resolution (when
 * there is one) into a single chronological sequence. Pure, so the ordering
 * rule can be unit-tested without persistence.
 */
export function buildCaseJournal(dispute: Dispute, evidence: Evidence[]): CaseJournalEvent[] {
  const events: CaseJournalEvent[] = [{ type: 'DISPUTE_OPENED', occurredAt: dispute.raisedAt }];

  for (const item of evidence) {
    events.push({
      type: 'EVIDENCE_SUBMITTED',
      occurredAt: item.createdAt,
      evidenceId: item.id,
      hash: item.hash,
    });
  }

  if (dispute.resolvedAt) {
    events.push({
      type: 'DISPUTE_RESOLVED',
      occurredAt: dispute.resolvedAt,
      status: dispute.status,
    });
  }

  return events.sort(compareCaseJournalEvents);
}

export function createGetCaseJournalUseCase(deps: GetCaseJournalDeps) {
  return async function getCaseJournal(input: GetCaseJournalInput): Promise<GetCaseJournalResult> {
    const dispute = await deps.disputeRepository.findByChainDeliveryId(input.chainDeliveryId);
    if (!dispute) {
      throw new DisputeNotFoundError();
    }

    const evidence = await deps.evidenceRepository.listByDisputeId(dispute.id);

    return {
      disputeId: dispute.id,
      chainDeliveryId: dispute.chainDeliveryId,
      events: buildCaseJournal(dispute, evidence),
    };
  };
}
