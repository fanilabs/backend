import { FleetNotFoundError, type FleetRepository } from '../domain/index.js';

function escapeCsvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function createExportMembershipRosterUseCase(fleetRepository: FleetRepository) {
  return async (chainFleetId: bigint): Promise<string> => {
    const roster = await fleetRepository.findMembershipRoster(chainFleetId);
    if (roster === null) throw new FleetNotFoundError();

    const rows = roster.map(({ driverAddress, status }) =>
      [driverAddress, status].map(escapeCsvField).join(','),
    );
    return ['driverAddress,status', ...rows].join('\r\n') + '\r\n';
  };
}
