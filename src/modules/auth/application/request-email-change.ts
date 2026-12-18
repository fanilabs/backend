import type { Mailer, TokenService, UserRepository } from '../domain/index.js';
import { EmailAlreadyRegisteredError, UserNotFoundError } from '../domain/index.js';
import { ValidationError } from '../../../shared/errors/app-error.js';

export interface RequestEmailChangeDeps {
  userRepository: UserRepository;
  tokenService: TokenService;
  mailer: Mailer;
}

export interface RequestEmailChangeInput {
  userId: string;
  email: string;
}

/**
 * Creates the use case that stages a replacement email for an account.
 *
 * Nothing about the account's login email changes here. The replacement is
 * only recorded as `pendingEmail` and a confirmation token is mailed to it;
 * the change takes effect only when {@link createConfirmEmailChangeUseCase}
 * consumes that token. Calling again replaces the previous staged address.
 *
 * The pre-check against existing accounts is advisory. The authoritative
 * uniqueness check happens in the repository, both when staging and when
 * applying, so concurrent claims cannot both succeed.
 */
export function createRequestEmailChangeUseCase(deps: RequestEmailChangeDeps) {
  return async function requestEmailChange(input: RequestEmailChangeInput): Promise<void> {
    const email = input.email.trim().toLowerCase();

    const user = await deps.userRepository.findById(input.userId);
    if (!user) {
      throw new UserNotFoundError();
    }

    if (email === user.email) {
      throw new ValidationError('New email must differ from the current email');
    }

    if (await deps.userRepository.findByEmail(email)) {
      throw new EmailAlreadyRegisteredError(email);
    }

    await deps.userRepository.stagePendingEmail(user.id, email);

    const token = deps.tokenService.issueEmailChangeToken(user, email);
    await deps.mailer.sendEmailChangeEmail(email, token);
  };
}
