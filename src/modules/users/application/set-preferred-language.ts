import type { UserPreferencesRepository } from '../domain/index.js';
import {
  InvalidLanguageTagError,
  UserNotFoundError,
  canonicalizeLanguageTag,
} from '../domain/index.js';

export interface SetPreferredLanguageDeps {
  userPreferencesRepository: UserPreferencesRepository;
}

export interface SetPreferredLanguageInput {
  userId: string;
  /** A BCP 47 tag in any equivalent spelling, or `null` to clear the preference. */
  preferredLanguage: string | null;
}

export interface SetPreferredLanguageResult {
  preferredLanguage: string | null;
}

/**
 * Creates a use case that stores the user's preferred language.
 *
 * The tag is canonicalized before persisting, so equivalent spellings
 * (`en-us`, `EN_US`, `en-US`) are stored identically. Throws
 * {@link InvalidLanguageTagError} for malformed tags and
 * {@link UserNotFoundError} if the user no longer exists.
 */
export function createSetPreferredLanguageUseCase(deps: SetPreferredLanguageDeps) {
  return async function setPreferredLanguage(
    input: SetPreferredLanguageInput,
  ): Promise<SetPreferredLanguageResult> {
    let preferredLanguage: string | null = null;
    if (input.preferredLanguage !== null) {
      preferredLanguage = canonicalizeLanguageTag(input.preferredLanguage);
      if (preferredLanguage === null) {
        throw new InvalidLanguageTagError(input.preferredLanguage);
      }
    }

    const updated = await deps.userPreferencesRepository.setPreferredLanguage(
      input.userId,
      preferredLanguage,
    );
    if (!updated) {
      throw new UserNotFoundError();
    }

    return { preferredLanguage };
  };
}
