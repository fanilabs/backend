import type {
  Clock,
  LoginLinkTokenRepository,
  Mailer,
  TokenService,
  UserRepository,
} from '../domain/index.js';

export interface RequestLoginLinkDeps {
  userRepository: UserRepository;
  loginLinkTokenRepository: LoginLinkTokenRepository;
  tokenService: TokenService;
  mailer: Mailer;
  clock: Clock;
}

export interface RequestLoginLinkInput {
  email: string;
}

const LOGIN_LINK_TTL_MS = 15 * 60 * 1000;

/**
 * Emails a single-use, short-lived sign-in link to a verified mailbox.
 *
 * Always resolves successfully. Unknown addresses and accounts whose email is
 * not yet verified receive no link, but the caller observes the same result,
 * so the endpoint cannot be used to enumerate registered accounts. Only the
 * hash of the link token is persisted.
 */
export function createRequestLoginLinkUseCase(deps: RequestLoginLinkDeps) {
  return async function requestLoginLink(input: RequestLoginLinkInput): Promise<void> {
    const email = input.email.trim().toLowerCase();
    const user = await deps.userRepository.findByEmail(email);
    if (!user || user.emailVerifiedAt === null) {
      return;
    }

    const token = deps.tokenService.issueLoginLinkToken();
    await deps.loginLinkTokenRepository.create({
      userId: user.id,
      tokenHash: deps.tokenService.hashToken(token),
      expiresAt: new Date(deps.clock.now().getTime() + LOGIN_LINK_TTL_MS),
    });
    await deps.mailer.sendLoginLinkEmail(user.email, token);
  };
}
