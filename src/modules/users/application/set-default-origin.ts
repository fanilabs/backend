import type { UserPreferencesRepository, UserReader } from '../domain/index.js';
import { UserNotFoundError } from '../domain/index.js';

export interface SetDefaultOriginDeps {
  userReader: UserReader;
  userPreferencesRepository: UserPreferencesRepository;
}

export interface SetDefaultOriginInput {
  userId: string;
  origin: string | null;
}

export interface SetDefaultOriginResult {
  defaultOrigin: string | null;
}

/**
 * Sets (or, with `origin: null`, clears) the private default pickup origin used to
 * prefill new shipments. Only the user's `defaultOrigin` column changes; existing
 * delivery records are never touched.
 */
export function createSetDefaultOriginUseCase(deps: SetDefaultOriginDeps) {
  return async function setDefaultOrigin(
    input: SetDefaultOriginInput,
  ): Promise<SetDefaultOriginResult> {
    const user = await deps.userReader.findById(input.userId);
    if (!user) {
      throw new UserNotFoundError();
    }

    await deps.userPreferencesRepository.setDefaultOrigin(input.userId, input.origin);
    return { defaultOrigin: input.origin };
  };
}
