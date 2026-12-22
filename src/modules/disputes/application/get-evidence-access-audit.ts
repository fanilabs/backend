import type {
  EvidenceAccessAuditEntry,
  EvidenceAccessAuditPort,
  EvidenceRepository,
} from '../domain/index.js';
import { EvidenceNotFoundError } from '../domain/index.js';

export interface GetEvidenceAccessAuditDeps {
  evidenceRepository: EvidenceRepository;
  evidenceAccessAudit: EvidenceAccessAuditPort;
}

export interface GetEvidenceAccessAuditResult {
  evidenceId: string;
  accesses: EvidenceAccessAuditEntry[];
}

/**
 * Admin-only use case returning restricted audit events for successful
 * downloads of an evidence item (#871).
 */
export function createGetEvidenceAccessAuditUseCase(deps: GetEvidenceAccessAuditDeps) {
  return async function getEvidenceAccessAudit(input: {
    evidenceId: string;
  }): Promise<GetEvidenceAccessAuditResult> {
    const evidence = await deps.evidenceRepository.findById(input.evidenceId);
    if (!evidence) {
      throw new EvidenceNotFoundError();
    }
    const accesses = await deps.evidenceAccessAudit.listAccessesByEvidenceId(input.evidenceId);
    return { evidenceId: input.evidenceId, accesses };
  };
}
