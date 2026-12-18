import type { Clock, ServiceCredentialRepository, TokenService } from '../domain/index.js';
import { InvalidServiceCredentialError } from '../domain/index.js';

export interface AuthenticateServiceCredentialDeps {
  serviceCredentialRepository: ServiceCredentialRepository;
  tokenService: TokenService;
  clock: Clock;
}

export interface AuthenticateServiceCredentialInput {
  credential: string;
}

export interface AuthenticateServiceCredentialResult {
  id: string;
  name: string;
  scopes: string[];
  expiresAt: Date;
}

/**
 * Resolves a presented machine credential to its scopes. Unknown, revoked
 * and expired credentials all raise the same error so callers cannot probe
 * which credentials exist.
 */
export function createAuthenticateServiceCredentialUseCase(
  deps: AuthenticateServiceCredentialDeps,
) {
  return async function authenticateServiceCredential(
    input: AuthenticateServiceCredentialInput,
  ): Promise<AuthenticateServiceCredentialResult> {
    const record = await deps.serviceCredentialRepository.findByTokenHash(
      deps.tokenService.hashToken(input.credential),
    );
    if (
      !record ||
      record.revokedAt !== null ||
      record.expiresAt.getTime() <= deps.clock.now().getTime()
    ) {
      throw new InvalidServiceCredentialError();
    }

    return {
      id: record.id,
      name: record.name,
      scopes: record.scopes,
      expiresAt: record.expiresAt,
    };
  };
}
