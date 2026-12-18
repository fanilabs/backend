import { FleetNotFoundError, type FleetRepository } from '../domain/index.js';

export function createGetInvitationLatencyUseCase(fleetRepository: FleetRepository) {
  return async (chainFleetId: bigint) => {
    const invitations = await fleetRepository.findAcceptedInvitations(chainFleetId);
    if (invitations === null) throw new FleetNotFoundError();

    let totalMs = 0;
    let minMs: number | null = null;
    let maxMs: number | null = null;
    for (const { invitedAt, acceptedAt } of invitations) {
      const elapsedMs = acceptedAt.getTime() - invitedAt.getTime();
      totalMs += elapsedMs;
      minMs = minMs === null ? elapsedMs : Math.min(minMs, elapsedMs);
      maxMs = maxMs === null ? elapsedMs : Math.max(maxMs, elapsedMs);
    }

    const count = invitations.length;
    return { count, averageMs: count === 0 ? null : totalMs / count, minMs, maxMs };
  };
}
