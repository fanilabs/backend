import { DisputeNotFoundError } from '../domain/errors.js';

export interface DisputeJournalReader {
  findJournal(chainDeliveryId: bigint): Promise<{
    raisedAt: Date;
    resolvedAt: Date | null;
    evidence: Array<{ id: string; createdAt: Date }>;
  } | null>;
}

type JournalEvent =
  | { type: 'opened' | 'resolved'; timestamp: string }
  | { type: 'evidence_submitted'; timestamp: string; evidenceId: string };

export function createGetDisputeJournalUseCase(reader: DisputeJournalReader) {
  return async (chainDeliveryId: bigint) => {
    const journal = await reader.findJournal(chainDeliveryId);
    if (!journal) throw new DisputeNotFoundError();

    const events: JournalEvent[] = [{ type: 'opened', timestamp: journal.raisedAt.toISOString() }];
    for (const evidence of journal.evidence) {
      events.push({
        type: 'evidence_submitted',
        timestamp: evidence.createdAt.toISOString(),
        evidenceId: evidence.id,
      });
    }
    if (journal.resolvedAt) {
      events.push({ type: 'resolved', timestamp: journal.resolvedAt.toISOString() });
    }

    // Stable sort preserves opening, evidence ID order, and resolution on ties.
    events.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    return { chainDeliveryId: chainDeliveryId.toString(), events };
  };
}
