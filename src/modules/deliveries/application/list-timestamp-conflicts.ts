import type { DeliveryRepository, TimestampConflict } from '../domain/index.js';
import { findTimestampConflicts } from '../domain/index.js';

export interface ListTimestampConflictsDeps {
  deliveryRepository: DeliveryRepository;
}

/**
 * Creates the use case behind the restricted data-quality report: every
 * delivery whose milestone timestamps are out of chronological order, one
 * entry per violated field pair.
 */
export function createListTimestampConflictsUseCase(deps: ListTimestampConflictsDeps) {
  return async function listTimestampConflicts(): Promise<TimestampConflict[]> {
    const snapshots = await deps.deliveryRepository.listTimestampSnapshots();
    return snapshots.flatMap(findTimestampConflicts);
  };
}
