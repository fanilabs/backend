import type { UserProfileRepository, UserRecord } from '../domain/index.js';

export interface UpdateDisplayNameDeps {
  userProfileRepository: UserProfileRepository;
}

export interface UpdateDisplayNameInput {
  userId: string;
  /** Already trimmed and length-checked by the interface layer; `null` clears the name. */
  displayName: string | null;
}

/**
 * Creates the use case that sets or clears the signed-in user's private display name.
 * The name is only ever written for the authenticated user's own row.
 */
export function createUpdateDisplayNameUseCase(deps: UpdateDisplayNameDeps) {
  return async function updateDisplayName(input: UpdateDisplayNameInput): Promise<UserRecord> {
    return deps.userProfileRepository.updateDisplayName(input.userId, input.displayName);
  };
}
