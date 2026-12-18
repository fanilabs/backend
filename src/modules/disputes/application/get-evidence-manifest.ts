import type {
  DisputeRepository,
  Evidence,
  EvidenceRepository,
  WalletOwnershipRepository,
} from '../domain/index.js';
import { DisputeNotFoundError, ForbiddenEvidenceAccessError } from '../domain/index.js';

export interface GetEvidenceManifestDeps {
  disputeRepository: DisputeRepository;
  evidenceRepository: EvidenceRepository;
  walletOwnershipRepository: WalletOwnershipRepository;
}

export interface GetEvidenceManifestInput {
  chainDeliveryId: bigint;
  requesterId: string;
  requesterRole: string;
}

export interface EvidenceManifestItem {
  evidenceId: string;
  hash: string;
  /** The evidence media type, stored as `contentType` on the row. */
  mediaType: string;
  createdAt: Date;
}

export interface GetEvidenceManifestResult {
  disputeId: string;
  chainDeliveryId: bigint;
  items: EvidenceManifestItem[];
}

/** Lifecycle gate, same as `downloadEvidence`: participants only see a case's
 * evidence while it is still open. */
const PARTICIPANT_VISIBLE_STATUS = 'OPEN';

/** Projects the manifest fields and leaves out `storageUrl`, which is a
 * physical storage path and must never be exposed to the client. Sorted by
 * `createdAt`, then `evidenceId`, so the same inventory always gives the same
 * list. */
export function buildEvidenceManifest(evidence: Evidence[]): EvidenceManifestItem[] {
  return evidence
    .map((item) => ({
      evidenceId: item.id,
      hash: item.hash,
      mediaType: item.contentType,
      createdAt: item.createdAt,
    }))
    .sort((a, b) => {
      const timeDiff = a.createdAt.getTime() - b.createdAt.getTime();
      if (timeDiff !== 0) return timeDiff;
      if (a.evidenceId === b.evidenceId) return 0;
      return a.evidenceId < b.evidenceId ? -1 : 1;
    });
}

export function createGetEvidenceManifestUseCase(deps: GetEvidenceManifestDeps) {
  return async function getEvidenceManifest(
    input: GetEvidenceManifestInput,
  ): Promise<GetEvidenceManifestResult> {
    const dispute = await deps.disputeRepository.findByChainDeliveryId(input.chainDeliveryId);
    if (!dispute) {
      throw new DisputeNotFoundError();
    }

    const allEvidence = await deps.evidenceRepository.listByDisputeId(dispute.id);

    if (input.requesterRole === 'ADMIN') {
      return {
        disputeId: dispute.id,
        chainDeliveryId: dispute.chainDeliveryId,
        items: buildEvidenceManifest(allEvidence),
      };
    }

    if (dispute.status !== PARTICIPANT_VISIBLE_STATUS) {
      throw new ForbiddenEvidenceAccessError();
    }

    // A non-admin only gets the rows they could download themselves. The raiser
    // can see every item in the case. An uploader can see their own item. For
    // legacy rows with no captured uploader id, current wallet ownership is the
    // fallback, matching `downloadEvidence`.
    const isRaiser = dispute.raisedByUserId === input.requesterId;
    const visible: Evidence[] = [];
    for (const item of allEvidence) {
      if (isRaiser || item.uploadedByUserId === input.requesterId) {
        visible.push(item);
        continue;
      }
      if (
        !item.uploadedByUserId &&
        (await deps.walletOwnershipRepository.isOwnedByUser(input.requesterId, item.uploadedBy))
      ) {
        visible.push(item);
      }
    }

    return {
      disputeId: dispute.id,
      chainDeliveryId: dispute.chainDeliveryId,
      items: buildEvidenceManifest(visible),
    };
  };
}
