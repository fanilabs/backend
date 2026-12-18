import type {
  Clock,
  LoginLinkTokenRepository,
  RefreshTokenRepository,
  TokenService,
  UserRepository,
} from '../domain/index.js';
import { InvalidLoginLinkError } from '../domain/index.js';
import type { LoginResult } from './login.js';

export interface RedeemLoginLinkDeps {
  userRepository: UserRepository;
  loginLinkTokenRepository: LoginLinkTokenRepository;
  refreshTokenRepository: RefreshTokenRepository;
  tokenService: TokenService;
  clock: Clock;
}

export interface RedeemLoginLinkInput {
  token: string;
}

/**
 * Exchanges a single-use login link for a normal access + refresh session.
 *
 * The link is consumed atomically before any session is issued, so a second
 * redemption of the same link (or any redemption after expiry) fails with
 * {@link InvalidLoginLinkError}.
 */
export function createRedeemLoginLinkUseCase(deps: RedeemLoginLinkDeps) {
  return async function redeemLoginLink(input: RedeemLoginLinkInput): Promise<LoginResult> {
    const userId = await deps.loginLinkTokenRepository.consume(
      deps.tokenService.hashToken(input.token),
      deps.clock.now(),
    );
    if (!userId) {
      throw new InvalidLoginLinkError();
    }

    const user = await deps.userRepository.findById(userId);
    if (!user) {
      throw new InvalidLoginLinkError();
    }

    const accessToken = deps.tokenService.issueAccessToken(user);
    const issued = deps.tokenService.issueRefreshToken(user);
    await deps.refreshTokenRepository.create({
      userId: user.id,
      tokenHash: issued.tokenHash,
      expiresAt: issued.expiresAt,
    });

    return {
      accessToken,
      refreshToken: issued.token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        emailVerifiedAt: user.emailVerifiedAt,
      },
    };
  };
}
