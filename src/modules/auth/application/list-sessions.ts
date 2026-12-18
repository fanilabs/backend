import type { Clock, RefreshTokenRepository } from '../domain/index.js';

export interface ListSessionsDeps {
  refreshTokenRepository: RefreshTokenRepository;
  clock: Clock;
}

export interface ListSessionsInput {
  userId: string;
}

export interface SessionSummary {
  /** Opaque refresh-token row id. Never the token itself or its hash. */
  id: string;
  createdAt: Date;
  expiresAt: Date;
}

/**
 * Lists the caller's own sessions that can still refresh credentials: not
 * revoked and not yet expired. Token material is deliberately dropped here so
 * it never reaches the interface layer.
 */
export function createListSessionsUseCase(deps: ListSessionsDeps) {
  return async function listSessions(input: ListSessionsInput): Promise<SessionSummary[]> {
    const records = await deps.refreshTokenRepository.listActiveForUser(
      input.userId,
      deps.clock.now(),
    );
    return records.map((record) => ({
      id: record.id,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
    }));
  };
}
