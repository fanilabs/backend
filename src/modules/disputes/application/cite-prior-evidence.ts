export interface EvidenceRef { id: string; disputeId: string }
export class CrossDisputeReferenceError extends Error {}

/** Store an optional same-case reference on a follow-up evidence submission. */
export function citePriorEvidence(
  disputeId: string,
  evidence: readonly EvidenceRef[],
  priorEvidenceId: string | null | undefined,
): EvidenceRef & { citesEvidenceId: string | null } {
  if (!priorEvidenceId) throw new Error('prior evidence id is required for a citation');
  const prior = evidence.find((e) => e.id === priorEvidenceId);
  if (!prior || prior.disputeId !== disputeId) {
    throw new CrossDisputeReferenceError('cannot cite evidence from a different dispute');
  }
  return { id: `followup-${priorEvidenceId}`, disputeId, citesEvidenceId: priorEvidenceId };
}
