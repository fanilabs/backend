import type { ServiceCredentialRepository } from '../domain/index.js';
import { ServiceCredentialNotFoundError } from '../domain/index.js';

export interface RevokeServiceCredentialDeps {
  serviceCredentialRepository: ServiceCredentialRepository;
}

export interface RevokeServiceCredentialInput {
  id: string;
}

/**
 * Revokes exactly one credential by id. Sibling credentials are untouched.
 * Idempotent: revoking an already-revoked credential succeeds without
 * rewriting its original `revokedAt`.
 */
export function createRevokeServiceCredentialUseCase(deps: RevokeServiceCredentialDeps) {
  return async function revokeServiceCredential(
    input: RevokeServiceCredentialInput,
  ): Promise<void> {
    const record = await deps.serviceCredentialRepository.findById(input.id);
    if (!record) {
      throw new ServiceCredentialNotFoundError();
    }
    if (record.revokedAt === null) {
      await deps.serviceCredentialRepository.revoke(record.id);
    }
  };
}
