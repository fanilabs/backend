import { randomBytes } from 'node:crypto';
import type { Clock, ServiceCredentialRepository, TokenService } from '../domain/index.js';
import { ServiceCredentialExpiryError } from '../domain/index.js';

const MAX_LIFETIME_MS = 365 * 24 * 60 * 60 * 1000;
const TOKEN_PREFIX = 'fsc_';

export interface IssueServiceCredentialDeps {
  serviceCredentialRepository: ServiceCredentialRepository;
  tokenService: TokenService;
  clock: Clock;
}

export interface IssueServiceCredentialInput {
  actorId: string;
  name: string;
  scopes: string[];
  expiresAt: Date;
}

export interface IssueServiceCredentialResult {
  id: string;
  name: string;
  scopes: string[];
  expiresAt: Date;
  /** Raw secret — returned exactly once; only its hash is persisted. */
  token: string;
}

/**
 * Issues a scoped, expiring machine credential for a backend integration.
 * Authorization (ADMIN only) is enforced at the route layer; this use case
 * owns the lifetime bounds: the expiry must be in the future and no more
 * than 365 days out, so a forgotten credential cannot live indefinitely.
 */
export function createIssueServiceCredentialUseCase(deps: IssueServiceCredentialDeps) {
  return async function issueServiceCredential(
    input: IssueServiceCredentialInput,
  ): Promise<IssueServiceCredentialResult> {
    const now = deps.clock.now().getTime();
    const expiresAtMs = input.expiresAt.getTime();
    if (expiresAtMs <= now || expiresAtMs > now + MAX_LIFETIME_MS) {
      throw new ServiceCredentialExpiryError(input.expiresAt.toISOString());
    }

    const token = `${TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
    const record = await deps.serviceCredentialRepository.create({
      name: input.name,
      tokenHash: deps.tokenService.hashToken(token),
      scopes: input.scopes,
      expiresAt: input.expiresAt,
      createdById: input.actorId,
    });

    return {
      id: record.id,
      name: record.name,
      scopes: record.scopes,
      expiresAt: record.expiresAt,
      token,
    };
  };
}
