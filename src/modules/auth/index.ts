import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { PrismaClient } from '@prisma/client';
import { getConfig } from '../../shared/config/index.js';
import { smtpSettingsFromEnv } from '../../shared/smtp/index.js';
import {
  createAuthenticateServiceCredentialUseCase,
  createIssueServiceCredentialUseCase,
  createLoginUseCase,
  createLogoutUseCase,
  createRefreshSessionUseCase,
  createRegisterUserUseCase,
  createRequestPasswordResetUseCase,
  createResetPasswordUseCase,
  createRevokeServiceCredentialUseCase,
  createVerifyEmailUseCase,
} from './application/index.js';
import {
  createBcryptPasswordHasher,
  createJwtTokenService,
  createPrismaRefreshTokenRepository,
  createPrismaServiceCredentialRepository,
  createPrismaUserRepository,
  selectMailer,
} from './infrastructure/index.js';
import { createAuthRoutes } from './interface/routes.js';

/**
 * Module composition root: wires the real infrastructure adapters into the
 * application use cases and returns a ready-to-register Fastify plugin.
 * This is the only file in the `auth` module allowed to see all four of its
 * layers (see eslint.config.js's `module-root` boundary) — everything
 * downstream of here only ever sees the ports/use cases it actually needs.
 */
export function createAuthModule(prisma: PrismaClient): FastifyPluginAsyncZod {
  const config = getConfig();
  const userRepository = createPrismaUserRepository(prisma);
  const refreshTokenRepository = createPrismaRefreshTokenRepository(prisma);
  const serviceCredentialRepository = createPrismaServiceCredentialRepository(prisma);
  const passwordHasher = createBcryptPasswordHasher();
  const tokenService = createJwtTokenService();
  // Selects the configured provider: `logger` in dev/test, the real
  // SMTP-backed mailer for smtp/sendgrid/ses — and, per selectMailer's
  // contract, a loud boot failure if production is still on `logger`.
  const mailer = selectMailer(config.NODE_ENV, config.MAIL_PROVIDER, smtpSettingsFromEnv(config));

  const useCases = {
    registerUser: createRegisterUserUseCase({
      userRepository,
      passwordHasher,
      tokenService,
      mailer,
    }),
    login: createLoginUseCase({
      userRepository,
      passwordHasher,
      tokenService,
      refreshTokenRepository,
    }),
    refreshSession: createRefreshSessionUseCase({
      userRepository,
      refreshTokenRepository,
      tokenService,
      clock: { now: () => new Date() },
    }),
    logout: createLogoutUseCase({ refreshTokenRepository, tokenService }),
    verifyEmail: createVerifyEmailUseCase({ userRepository, tokenService }),
    requestPasswordReset: createRequestPasswordResetUseCase({
      userRepository,
      tokenService,
      mailer,
    }),
    resetPassword: createResetPasswordUseCase({
      userRepository,
      passwordHasher,
      tokenService,
      refreshTokenRepository,
    }),
    issueServiceCredential: createIssueServiceCredentialUseCase({
      serviceCredentialRepository,
      tokenService,
      clock: { now: () => new Date() },
    }),
    revokeServiceCredential: createRevokeServiceCredentialUseCase({
      serviceCredentialRepository,
    }),
    authenticateServiceCredential: createAuthenticateServiceCredentialUseCase({
      serviceCredentialRepository,
      tokenService,
      clock: { now: () => new Date() },
    }),
  };

  return createAuthRoutes(useCases);
}
