import type { SignInEventReader, SignInEventRecord } from '../domain/index.js';

/**
 * Upper bound on history returned to the account owner. Must not exceed the
 * per-user retention the auth module enforces when it records sign-ins.
 */
export const SIGN_IN_HISTORY_LIMIT = 20;

export interface ListSignInEventsDeps {
  signInEventReader: SignInEventReader;
}

export interface ListSignInEventsInput {
  userId: string;
}

/**
 * Creates a use case that returns the user's most recent successful sign-ins
 * (at most {@link SIGN_IN_HISTORY_LIMIT}, newest first).
 */
export function createListSignInEventsUseCase(deps: ListSignInEventsDeps) {
  return async function listSignInEvents(
    input: ListSignInEventsInput,
  ): Promise<SignInEventRecord[]> {
    return deps.signInEventReader.listRecentByUserId(input.userId, SIGN_IN_HISTORY_LIMIT);
  };
}
