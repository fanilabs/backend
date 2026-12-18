import type { DriverProfile, DriverProfileRepository } from '../domain/index.js';

export interface CompareDriverProfilesDeps {
  driverProfileRepository: DriverProfileRepository;
}

export interface CompareDriverProfilesInput {
  left: string;
  right: string;
}

export interface DriverProfileComparisonSide {
  address: string;
  /** `null` when no driver profile is registered for `address`. */
  profile: DriverProfile | null;
}

/**
 * Creates the use case for comparing two drivers' reputation profiles.
 *
 * Each address is looked up independently: a missing profile on one side is
 * reported as `profile: null` for that side only and never fails the other.
 *
 * @param deps - Use case dependencies; requires a `driverProfileRepository`.
 * @returns An async function resolving to both sides, in the order supplied.
 */
export function createCompareDriverProfilesUseCase(deps: CompareDriverProfilesDeps) {
  return async function compareDriverProfiles(
    input: CompareDriverProfilesInput,
  ): Promise<{ left: DriverProfileComparisonSide; right: DriverProfileComparisonSide }> {
    const [left, right] = await Promise.all([
      deps.driverProfileRepository.findByAddress(input.left),
      deps.driverProfileRepository.findByAddress(input.right),
    ]);
    return {
      left: { address: input.left, profile: left },
      right: { address: input.right, profile: right },
    };
  };
}
