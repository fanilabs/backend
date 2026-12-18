import type { FleetRepository, PaginationOptions } from '../domain/ports.js';

export function createListFleetsByTreasuryUseCase(fleetRepository: FleetRepository) {
  return (treasuryAddress: string, options: PaginationOptions) =>
    fleetRepository.listFleetsByTreasury(treasuryAddress, options);
}
