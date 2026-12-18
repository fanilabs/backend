import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { PrismaClient } from '@prisma/client';
import { getConfig } from '../../shared/config/index.js';
import { smtpSettingsFromEnv } from '../../shared/smtp/index.js';
import {
  createLoginUseCase,
  createListSessionsUseCase,
  createLogoutUseCase,
  createRefreshSessionUseCase,
  createRegenerateRecoveryCodesUseCase,
  createRegisterUserUseCase,
  createRenameSessionUseCase,
  createRequestPasswordResetUseCase,
  createResetPasswordUseCase,
  createRevokeOtherSessionsUseCase,
  createVerifyEmailUseCase,
} from './application/index.js';
import {
  createBcryptPasswordHasher,
  createJwtTokenService,
  createPrismaRecoveryCodeRepository,
  createPrismaRefreshTokenRepository,
  createPrismaSignInEventRepository,
  createPrismaUserRepository,
  createRecoveryCodeGenerator,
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
  const recoveryCodeRepository = createPrismaRecoveryCodeRepository(prisma);
  const recoveryCodeGenerator = createRecoveryCodeGenerator();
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
      signInEventRepository,
    }),
    refreshSession: createRefreshSessionUseCase({
      userRepository,
      refreshTokenRepository,
      tokenService,
      clock: { now: () => new Date() },
    }),
    logout: createLogoutUseCase({ refreshTokenRepository, tokenService }),
    revokeOtherSessions: createRevokeOtherSessionsUseCase({
      refreshTokenRepository,
      tokenService,
      clock: { now: () => new Date() },
    }),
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
      mailer,
    }),
    regenerateRecoveryCodes: createRegenerateRecoveryCodesUseCase({
      recoveryCodeRepository,
      recoveryCodeGenerator,
    }),
  };

  return createAuthRoutes(useCases);
}
