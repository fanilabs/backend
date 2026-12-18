import type { Clock, RefreshTokenRepository, TokenService } from '../domain/index.js';
import { InvalidRefreshTokenError } from '../domain/index.js';

export interface RenameSessionDeps {
  refreshTokenRepository: RefreshTokenRepository;
  tokenService: TokenService;
  clock: Clock;
}

export interface RenameSessionInput {
  refreshToken: string;
  name: string;
}

export interface RenameSessionResult {
  name: string;
}

/**
 * Names a live sign-in session for recognition in session management. The
 * session is identified by its refresh token, the same credential `refresh`
 * and `logout` take. Only the display name changes: expiry and revocation
 * are left untouched, so renaming cannot extend or revoke a session.
 */
export function createRenameSessionUseCase(deps: RenameSessionDeps) {
  return async function renameSession(input: RenameSessionInput): Promise<RenameSessionResult> {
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

    await deps.refreshTokenRepository.rename(record.id, input.name);

    return { name: input.name };
  };
}
