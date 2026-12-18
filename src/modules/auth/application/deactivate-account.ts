import type {
  AuthContextInvalidator,
  Clock,
  PasswordHasher,
  RefreshTokenRepository,
  UserRepository,
} from '../domain/index.js';
import { InvalidCredentialsError, UserNotFoundError } from '../domain/index.js';

export interface DeactivateAccountDeps {
  userRepository: UserRepository;
  refreshTokenRepository: RefreshTokenRepository;
  passwordHasher: PasswordHasher;
  authContextInvalidator: AuthContextInvalidator;
  clock: Clock;
}

export interface DeactivateAccountInput {
  userId: string;
  password: string;
}

/**
 * Self-service deactivation. Suspends access without deleting anything: the
 * user row and its historical records are kept, and `deactivatedAt` is set.
 *
 * The password is re-verified because a stolen access token alone must not be
 * enough to lock a victim out of their own account.
 *
 * Order matters: `deactivatedAt` is written first (with the tokenVersion bump in
 * the same statement) so no new session can start; then refresh tokens are
 * revoked; then the auth guard's cache is evicted so the tokenVersion bump takes
 * effect on the next request instead of after the cache TTL.
 */
export function createDeactivateAccountUseCase(deps: DeactivateAccountDeps) {
  return async function deactivateAccount(input: DeactivateAccountInput): Promise<void> {
    const user = await deps.userRepository.findById(input.userId);
    if (!user) {
      throw new UserNotFoundError();
    }

    const passwordMatches = await deps.passwordHasher.compare(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw new InvalidCredentialsError();
    }

    if (user.deactivatedAt !== null) {
      return;
    }

    await deps.userRepository.deactivate(user.id, deps.clock.now());
    await deps.refreshTokenRepository.revokeAllForUser(user.id);
    await deps.authContextInvalidator.invalidateUser(user.id);
  };
}
