import type { DriverProfileRepository, DriverTier } from '../domain/index.js';

export function createListDriverProfilesUseCase(deps: { driverProfileRepository: DriverProfileRepository }) {
  return async (input: { cursor?: string; limit: number; tier?: DriverTier }) => {
    const rows = await deps.driverProfileRepository.list({ after: input.cursor, limit: input.limit + 1, tier: input.tier });
    const items = rows.slice(0, input.limit);
    return { items, nextCursor: rows.length > input.limit ? items[items.length - 1]!.address : null };
  };
}
