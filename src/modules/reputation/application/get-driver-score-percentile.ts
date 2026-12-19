import type { DriverProfileRepository } from '../domain/index.js';
import { DriverProfileNotFoundError } from '../domain/index.js';

export interface GetDriverScorePercentileDeps {
  driverProfileRepository: DriverProfileRepository;
}

export interface GetDriverScorePercentileInput {
  address: string;
}

export interface DriverScorePercentile {
  address: string;
  reputationScore: number;
  /** Fraction of registered drivers whose score is at or below this driver's score, in (0, 1]. */
  percentile: number;
}

/**
 * Creates the use case for a driver's score percentile across all registered drivers.
 *
 * The percentile is `count(score <= driver's score) / count(all drivers)`, so drivers
 * with tied scores always receive the same value.
 *
 * @param deps - Use case dependencies; requires a `driverProfileRepository`.
 * @returns An async function that resolves to the driver's percentile or throws
 *   when no profile exists for the requested address.
 */
export function createGetDriverScorePercentileUseCase(deps: GetDriverScorePercentileDeps) {
  return async function getDriverScorePercentile(
    input: GetDriverScorePercentileInput,
  ): Promise<DriverScorePercentile> {
    const profile = await deps.driverProfileRepository.findByAddress(input.address);
    if (!profile) {
      throw new DriverProfileNotFoundError();
    }
    const [atOrBelow, total] = await Promise.all([
      deps.driverProfileRepository.countWithScoreAtOrBelow(profile.reputationScore),
      deps.driverProfileRepository.countAll(),
    ]);
    return {
      address: profile.address,
      reputationScore: profile.reputationScore,
      percentile: atOrBelow / total,
    };
  };
}
