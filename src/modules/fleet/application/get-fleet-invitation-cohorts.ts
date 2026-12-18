import type { FleetRepository } from '../domain/index.js';
import { FleetNotFoundError } from '../domain/index.js';

export interface GetFleetInvitationCohortsDeps {
  fleetRepository: FleetRepository;
}

export interface GetFleetInvitationCohortsInput {
  chainFleetId: bigint;
}

export interface FleetInvitationCohort {
  /** Invitation month in UTC, formatted `YYYY-MM`. */
  month: string;
  invitedCount: number;
  /** Invitations from this cohort that have been accepted, including those
   * accepted in a later month. */
  acceptedCount: number;
}

export interface FleetInvitationCohortsResult {
  cohorts: FleetInvitationCohort[];
}

/**
 * Creates a use case that groups a fleet's invitations by the UTC month they
 * were sent, with the number of each cohort's invitations that were accepted.
 * Cohorts are returned oldest first. Throws `FleetNotFoundError` when the fleet
 * is not indexed.
 */
export function createGetFleetInvitationCohortsUseCase(deps: GetFleetInvitationCohortsDeps) {
  return async function getFleetInvitationCohorts(
    input: GetFleetInvitationCohortsInput,
  ): Promise<FleetInvitationCohortsResult> {
    const records = await deps.fleetRepository.listInvitationRecords(input.chainFleetId);
    if (records === null) {
      throw new FleetNotFoundError();
    }

    const cohortsByMonth = new Map<string, FleetInvitationCohort>();
    for (const record of records) {
      const month = record.invitedAt.toISOString().slice(0, 7);
      let cohort = cohortsByMonth.get(month);
      if (!cohort) {
        cohort = { month, invitedCount: 0, acceptedCount: 0 };
        cohortsByMonth.set(month, cohort);
      }
      cohort.invitedCount += 1;
      if (record.acceptedAt !== null) {
        cohort.acceptedCount += 1;
      }
    }

    const cohorts = [...cohortsByMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
    return { cohorts };
  };
}
