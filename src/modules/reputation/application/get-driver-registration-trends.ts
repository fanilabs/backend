import type { DriverProfileRepository, DriverRegistrationMonth } from '../domain/index.js';

/**
 * Creates the use case for counting new driver registrations per UTC month.
 *
 * @param deps - Use case dependencies; requires a `driverProfileRepository`.
 * @returns An async function resolving to one entry per month that has at
 *   least one registration, ascending by month.
 */
export function createGetDriverRegistrationTrendsUseCase(deps: {
  driverProfileRepository: DriverProfileRepository;
}) {
  return async function getDriverRegistrationTrends(): Promise<DriverRegistrationMonth[]> {
    return deps.driverProfileRepository.countRegistrationsByMonth();
  };
}
