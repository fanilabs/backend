import type { FleetRepository } from '../domain/index.js';
import { FleetNotFoundError } from '../domain/index.js';
import { ValidationError } from '../../../shared/errors/index.js';

export interface GetSharedFleetDriversDeps {
  fleetRepository: FleetRepository;
}

export interface GetSharedFleetDriversInput {
  chainFleetId: bigint;
  otherChainFleetId: bigint;
}

export interface SharedFleetDriversResult {
  driverAddresses: string[];
  totalSharedDrivers: number;
}

/**
 * Creates a use case that returns the driver addresses with an active
 * membership in both of the given fleets. Pending invitations do not count
 * as active memberships. Throws `FleetNotFoundError` when either fleet is not
 * indexed, and `ValidationError` when both ids refer to the same fleet.
 */
export function createGetSharedFleetDriversUseCase(deps: GetSharedFleetDriversDeps) {
  return async function getSharedFleetDrivers(
    input: GetSharedFleetDriversInput,
  ): Promise<SharedFleetDriversResult> {
    if (input.chainFleetId === input.otherChainFleetId) {
      throw new ValidationError('The two fleet ids must be different');
    }

    const [members, otherMembers] = await Promise.all([
      deps.fleetRepository.findActiveMemberAddresses(input.chainFleetId),
      deps.fleetRepository.findActiveMemberAddresses(input.otherChainFleetId),
    ]);
    if (members === null || otherMembers === null) {
      throw new FleetNotFoundError();
    }

    const otherSet = new Set(otherMembers);
    const driverAddresses = members.filter((address) => otherSet.has(address));

    return { driverAddresses, totalSharedDrivers: driverAddresses.length };
  };
}
