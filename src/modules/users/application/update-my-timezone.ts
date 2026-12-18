import type { UserProfileRepository, UserReader, UserRecord } from '../domain/index.js';
import { UserNotFoundError } from '../domain/index.js';

export interface UpdateMyTimezoneDeps {
  userReader: UserReader;
  userProfileRepository: UserProfileRepository;
}

export interface UpdateMyTimezoneInput {
  userId: string;
  /** Already validated as a canonical IANA zone name at the interface boundary. */
  timezone: string;
}

/**
 * Creates the use case that stores the requesting user's IANA time zone for
 * local-time reporting. Scoped to `input.userId`, which `routes.ts` always
 * takes from the authenticated principal.
 */
export function createUpdateMyTimezoneUseCase(deps: UpdateMyTimezoneDeps) {
  return async function updateMyTimezone(input: UpdateMyTimezoneInput): Promise<UserRecord> {
    const user = await deps.userReader.findById(input.userId);
    if (!user) {
      throw new UserNotFoundError();
    }

    return deps.userProfileRepository.updateTimezone(input.userId, input.timezone);
  };
}
