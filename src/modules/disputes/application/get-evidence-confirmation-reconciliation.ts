import { logger } from '../../../shared/logger/index.js';
import type { DisputeContractReader } from '../domain/index.js';

const log = logger.child({ module: 'get-evidence-confirmation-reconciliation' });

export interface EvidenceConfirmationCaseRow {
  disputeId: string;
  chainDeliveryId: bigint;
  evidenceHashes: string[];
}

export interface EvidenceConfirmationReconciliationReader {
  listCasesWithEvidence(): Promise<EvidenceConfirmationCaseRow[]>;
}

export interface GetEvidenceConfirmationReconciliationDeps {
  reader: EvidenceConfirmationReconciliationReader;
  contractReader: DisputeContractReader;
}

export interface EvidenceConfirmationReconciliationItem {
  disputeId: string;
  chainDeliveryId: string;
  submittedCount: number;
  /**
   * Number of off-chain evidence hashes that are confirmed on-chain.
   * `null` when the on-chain lookup failed (so zero confirmations cannot be
   * distinguished from "unknown" without this field).
   */
  confirmedCount: number | null;
  awaitingConfirmationCount: number | null;
  chainLookupFailed: boolean;
}

export type GetEvidenceConfirmationReconciliationResult = EvidenceConfirmationReconciliationItem[];

/**
 * Reviewer reconciliation view: per case, compares off-chain submissions to
 * on-chain confirmations. Uses the same hash-confirmation semantics as
 * `getDispute` (a hash is confirmed only if it appears in the chain case's
 * `evidence_hashes`). A chain lookup failure is reported explicitly and does
 * NOT produce a zero-confirmation count.
 */
export function createGetEvidenceConfirmationReconciliationUseCase(
  deps: GetEvidenceConfirmationReconciliationDeps,
) {
  return async function getEvidenceConfirmationReconciliation(): Promise<GetEvidenceConfirmationReconciliationResult> {
    const cases = await deps.reader.listCasesWithEvidence();
    const results: EvidenceConfirmationReconciliationItem[] = [];

    for (const disputeCase of cases) {
      const submittedCount = disputeCase.evidenceHashes.length;
      try {
        const chainCase = await deps.contractReader.getDispute(disputeCase.chainDeliveryId);
        const onChainHashSet = new Set(chainCase.evidenceHashes);
        const confirmedCount = disputeCase.evidenceHashes.filter((h) => onChainHashSet.has(h)).length;
        results.push({
          disputeId: disputeCase.disputeId,
          chainDeliveryId: disputeCase.chainDeliveryId.toString(),
          submittedCount,
          confirmedCount,
          awaitingConfirmationCount: submittedCount - confirmedCount,
          chainLookupFailed: false,
        });
      } catch (error: unknown) {
        log.debug(
          { err: error, chainDeliveryId: disputeCase.chainDeliveryId.toString() },
          'Chain dispute lookup failed during evidence confirmation reconciliation',
        );
        results.push({
          disputeId: disputeCase.disputeId,
          chainDeliveryId: disputeCase.chainDeliveryId.toString(),
          submittedCount,
          confirmedCount: null,
          awaitingConfirmationCount: null,
          chainLookupFailed: true,
        });
      }
    }

    return results;
  };
}
