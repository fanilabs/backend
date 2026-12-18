import type { AuditLogRepository, UnlinkedAuditActorGroup } from '../domain/index.js';

export interface ListUnlinkedAuditActorsDeps {
  auditLogRepository: AuditLogRepository;
}

export interface ListUnlinkedAuditActorsInput {
  limit?: number;
}

export interface ListUnlinkedAuditActorsResult {
  items: UnlinkedAuditActorGroup[];
  /** Effective group limit after clamping to `MAX_LIMIT`. */
  limit: number;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

/**
 * Reports audit entries whose actor relation has been cleared (`actorId`
 * NULL), grouped by the `actorLabel` retained on them, so a reviewer can still
 * account for historical activity after the actor row was removed.
 */
export function createListUnlinkedAuditActorsUseCase(deps: ListUnlinkedAuditActorsDeps) {
  return async function listUnlinkedAuditActors(
    input: ListUnlinkedAuditActorsInput = {},
  ): Promise<ListUnlinkedAuditActorsResult> {
    const limit = Math.min(Math.max(input.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    const items = await deps.auditLogRepository.groupUnlinkedByActorLabel(limit);
    return { items, limit };
  };
}
