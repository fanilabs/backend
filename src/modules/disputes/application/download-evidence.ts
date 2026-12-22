import type {
  DisputeRepository,
  EvidenceAccessAuditPort,
  EvidenceRepository,
  EvidenceStorage,
  WalletOwnershipRepository,
} from '../domain/index.js';
import { EvidenceNotFoundError, ForbiddenEvidenceAccessError } from '../domain/index.js';

export interface DownloadEvidenceInput {
  evidenceId: string;
  requesterId: string;
  requesterRole: string;
}

export interface DownloadEvidenceResult {
  bytes: Buffer;
  contentType: string;
}

export interface DownloadEvidenceDeps {
  evidenceRepository: EvidenceRepository;
  evidenceStorage: EvidenceStorage;
  disputeRepository: DisputeRepository;
  walletOwnershipRepository: WalletOwnershipRepository;
  evidenceAccessAudit?: EvidenceAccessAuditPort;
}

export function createDownloadEvidenceUseCase(deps: DownloadEvidenceDeps) {
  const {
    evidenceRepository,
    evidenceStorage,
    disputeRepository,
    walletOwnershipRepository,
    evidenceAccessAudit,
  } = deps;

  return async function downloadEvidence(
    input: DownloadEvidenceInput,
  ): Promise<DownloadEvidenceResult> {
    const evidence = await evidenceRepository.findById(input.evidenceId);
    if (!evidence) {
      throw new EvidenceNotFoundError();
    }

    const dispute = await disputeRepository.findById(evidence.disputeId);
    if (!dispute) {
      throw new EvidenceNotFoundError();
    }

    if (input.requesterRole !== 'ADMIN') {
      // Lifecycle gate: participants may only download evidence while the
      // dispute is still open. Resolved disputes stop exposing evidence to
      // participants.
      if (dispute.status !== 'OPEN') {
        throw new ForbiddenEvidenceAccessError();
      }

      const isRaiser = dispute.raisedByUserId === input.requesterId;
      const isUploader = evidence.uploadedByUserId === input.requesterId;

      let isAuthorized = isRaiser || isUploader;

      if (!isAuthorized && !evidence.uploadedByUserId) {
        // Legacy evidence rows (no uploadedByUserId captured at upload time)
        // fall back to current wallet ownership of the uploadedBy address.
        isAuthorized = await walletOwnershipRepository.isOwnedByUser(
          input.requesterId,
          evidence.uploadedBy,
        );
      }

      if (!isAuthorized) {
        throw new ForbiddenEvidenceAccessError();
      }
    }

    const stored = await evidenceStorage.read(evidence.storageUrl);

    if (evidenceAccessAudit) {
      await evidenceAccessAudit.recordAccess({
        evidenceId: evidence.id,
        disputeId: dispute.id,
        chainDeliveryId: dispute.chainDeliveryId,
        actorId: input.requesterId,
        actorRole: input.requesterRole,
      });
    }

    return { bytes: stored, contentType: evidence.contentType };
  };
}
