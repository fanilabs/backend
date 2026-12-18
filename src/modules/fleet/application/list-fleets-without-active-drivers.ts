import type { FleetPage, FleetRepository, OffsetPaginationOptions } from '../domain/index.js';

export interface ListFleetsWithoutActiveDriversDeps {
  fleetRepository: FleetRepository;
}

export type ListFleetsWithoutActiveDriversInput = OffsetPaginationOptions;

/**
 * Creates a use case that lists registered fleets with no active membership,
 * so operations can find fleets that cannot currently take assignments.
 * Fleets with only pending invitations are included.
 */
export function createListFleetsWithoutActiveDriversUseCase(
  deps: ListFleetsWithoutActiveDriversDeps,
) {
  return async function listFleetsWithoutActiveDrivers(
    input: ListFleetsWithoutActiveDriversInput,
  ): Promise<FleetPage> {
    return deps.fleetRepository.listFleetsWithoutActiveDrivers({
      limit: input.limit ?? 20,
      offset: input.offset ?? 0,
    });
  };
}
