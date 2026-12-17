import type { FleetRepository, PaginationOptions } from '../domain/ports.js';

export function createListMyFleetsUseCase(fleetRepository: FleetRepository) {
  return (ownerAddress: string, options: PaginationOptions) =>
    fleetRepository.listFleetsByOwner(ownerAddress, options);
}
