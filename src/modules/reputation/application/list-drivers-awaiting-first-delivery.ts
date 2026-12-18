import type { DriverProfileRepository } from '../domain/index.js';

export function createListDriversAwaitingFirstDeliveryUseCase(deps: { driverProfileRepository: DriverProfileRepository }) {
  return async (input: { cursor?: string; limit: number }) => {
    const rows = await deps.driverProfileRepository.listAwaitingFirstDelivery({ after: input.cursor, limit: input.limit + 1 });
    const items = rows.slice(0, input.limit);
    return { items, nextCursor: rows.length > input.limit ? items[items.length - 1]!.address : null };
  };
}
