import type { TokenService, UserRepository } from '../domain/index.js';
import { InvalidVerificationTokenError, UserNotFoundError } from '../domain/index.js';

export interface ConfirmEmailChangeDeps {
  userRepository: UserRepository;
  tokenService: TokenService;
}

export interface ConfirmEmailChangeInput {
  token: string;
}

/**
 * Creates the use case that completes an account email change.
 *
 * The token must match the address currently staged on the account. A token
 * for an address that has since been superseded, or one already consumed,
 * is rejected with {@link InvalidVerificationTokenError}. Unlike email
 * verification this is not idempotent: a second confirmation after success
 * is rejected, because the staged claim has already been cleared.
 */
export function createConfirmEmailChangeUseCase(deps: ConfirmEmailChangeDeps) {
  return async function confirmEmailChange(input: ConfirmEmailChangeInput): Promise<void> {
    let claims;
    try {
      claims = deps.tokenService.verifyEmailChangeToken(input.token);
    } catch {
      throw new InvalidVerificationTokenError();
    }

    const user = await deps.userRepository.findById(claims.userId);
    if (!user) {
      throw new UserNotFoundError();
    }

    if (user.pendingEmail !== claims.newEmail) {
      throw new InvalidVerificationTokenError();
    }

    const applied = await deps.userRepository.applyPendingEmail(user.id, claims.newEmail);
    if (!applied) {
      throw new InvalidVerificationTokenError();
    }
  };
}
