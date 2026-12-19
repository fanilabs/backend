import type { AuditLogEntry } from '../domain/index.js';

/**
 * Reads every audit row for one entity, oldest first. Both keys are matched
 * exactly: `entityId` alone is not unique across entity types, so the reader
 * must always filter on the `(entityType, entityId)` pair.
 */
export interface EntityAuditTrailReader {
  listByEntity(entityType: string, entityId: string): Promise<AuditLogEntry[]>;
}

export interface ListEntityAuditTrailInput {
  entityType: string;
  entityId: string;
}

export interface ListEntityAuditTrailDeps {
  entityAuditTrailReader: EntityAuditTrailReader;
}

/**
 * Creates the use case that returns the administrative history of a single
 * entity as a chronological (ascending) audit extract.
 *
 * @param deps - Dependencies required by the use case.
 * @param deps.entityAuditTrailReader - Reader that fetches audit rows by entity key.
 * @returns An async function that resolves with the entity's audit rows, oldest first.
 */
export function createListEntityAuditTrailUseCase(deps: ListEntityAuditTrailDeps) {
  return async function listEntityAuditTrail(
    input: ListEntityAuditTrailInput,
  ): Promise<AuditLogEntry[]> {
    return deps.entityAuditTrailReader.listByEntity(input.entityType, input.entityId);
  };
}
