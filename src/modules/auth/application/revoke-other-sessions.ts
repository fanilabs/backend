import type { Clock, RefreshTokenRepository, TokenService } from '../domain/index.js';
import { InvalidRefreshTokenError } from '../domain/index.js';

export interface RevokeOtherSessionsDeps {
  refreshTokenRepository: RefreshTokenRepository;
  tokenService: TokenService;
  clock: Clock;
}

export interface RevokeOtherSessionsInput {
  refreshToken: string;
}

export interface RevokeOtherSessionsResult {
  revokedCount: number;
}

/**
 * Signs out every other refresh session of the presented token's account while
 * keeping the requesting session alive. Idempotent: once the other sessions are
 * gone, repeating the call succeeds and revokes nothing.
 */
export function createRevokeOtherSessionsUseCase(deps: RevokeOtherSessionsDeps) {
  return async function revokeOtherSessions(
    input: RevokeOtherSessionsInput,
  ): Promise<RevokeOtherSessionsResult> {
    let verified;
    try {
      verified = deps.tokenService.verifyRefreshToken(input.refreshToken);
    } catch {
      throw new InvalidRefreshTokenError();
    }

    const record = await deps.refreshTokenRepository.findByTokenHash(verified.tokenHash);
    if (
      !record ||
      record.userId !== verified.userId ||
      record.revokedAt !== null ||
      record.expiresAt.getTime() < deps.clock.now().getTime()
    ) {
      throw new InvalidRefreshTokenError();
    }

    const revokedCount = await deps.refreshTokenRepository.revokeOtherSessionsForUser(
      record.userId,
      record.id,
    );
    return { revokedCount };
  };
}
