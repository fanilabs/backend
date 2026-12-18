import type { DisputeStatus, EvidenceHashIndex, EvidenceHashOccurrence } from '../domain/index.js';

export interface FindReusedEvidenceHashDeps {
  evidenceHashIndex: EvidenceHashIndex;
}

export interface FindReusedEvidenceHashInput {
  /** Lowercase hex SHA-256 digest. */
  hash: string;
}

export interface ReusedEvidenceCase {
  disputeId: string;
  chainDeliveryId: bigint;
  status: DisputeStatus;
}

export interface FindReusedEvidenceHashResult {
  hash: string;
  caseCount: number;
  cases: ReusedEvidenceCase[];
}

/** Collapses evidence rows into distinct cases. A case that holds the same
 * hash on several rows is counted once. Output is sorted by
 * `chainDeliveryId`. Pure, so the counting rule can be unit-tested. */
export function distinctCasesForHash(occurrences: EvidenceHashOccurrence[]): ReusedEvidenceCase[] {
  const byDispute = new Map<string, ReusedEvidenceCase>();
  for (const occurrence of occurrences) {
    if (byDispute.has(occurrence.disputeId)) continue;
    byDispute.set(occurrence.disputeId, {
      disputeId: occurrence.disputeId,
      chainDeliveryId: occurrence.chainDeliveryId,
      status: occurrence.status,
    });
  }
  return [...byDispute.values()].sort((a, b) =>
    a.chainDeliveryId < b.chainDeliveryId ? -1 : a.chainDeliveryId > b.chainDeliveryId ? 1 : 0,
  );
}

export function createFindReusedEvidenceHashUseCase(deps: FindReusedEvidenceHashDeps) {
  return async function findReusedEvidenceHash(
    input: FindReusedEvidenceHashInput,
  ): Promise<FindReusedEvidenceHashResult> {
    const occurrences = await deps.evidenceHashIndex.findOccurrencesByHash(input.hash);
    const cases = distinctCasesForHash(occurrences);
    return { hash: input.hash, caseCount: cases.length, cases };
  };
}
