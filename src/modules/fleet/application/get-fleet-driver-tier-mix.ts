import type { DriverTier, FleetRepository } from '../domain/index.js';
import { FleetNotFoundError } from '../domain/index.js';

export interface GetFleetDriverTierMixDeps {
  fleetRepository: FleetRepository;
}

export interface GetFleetDriverTierMixInput {
  chainFleetId: bigint;
}

export interface FleetDriverTierMixResult {
  /** Active members of the fleet, including those without a profile. */
  totalActiveDrivers: number;
  /** Count of active members per reputation tier. */
  tiers: Record<DriverTier, number>;
  /** Active members with no reputation profile, counted separately from
   * `tiers`. */
  missingProfiles: number;
}

/**
 * Creates a use case that summarizes a fleet's active drivers by reputation
 * tier. Active drivers without a driver profile are counted in
 * `missingProfiles`, not in any tier. Throws `FleetNotFoundError` when the
 * fleet is not indexed.
 */
export function createGetFleetDriverTierMixUseCase(deps: GetFleetDriverTierMixDeps) {
  return async function getFleetDriverTierMix(
    input: GetFleetDriverTierMixInput,
  ): Promise<FleetDriverTierMixResult> {
    const memberTiers = await deps.fleetRepository.listActiveMemberTiers(input.chainFleetId);
    if (memberTiers === null) {
      throw new FleetNotFoundError();
    }

    const tiers: Record<DriverTier, number> = { BRONZE: 0, SILVER: 0, GOLD: 0 };
    let missingProfiles = 0;
    for (const tier of memberTiers) {
      if (tier === null) {
        missingProfiles += 1;
      } else {
        tiers[tier] += 1;
      }
    }

    return {
      totalActiveDrivers: memberTiers.length,
      tiers,
      missingProfiles,
    };
  };
}
