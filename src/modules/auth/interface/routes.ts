import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireUser } from '../../../shared/http/index.js';
import type {
  createListSessionsUseCase,
  createLoginUseCase,
  createLogoutUseCase,
  createRefreshSessionUseCase,
  createRegenerateRecoveryCodesUseCase,
  createRegisterUserUseCase,
  createRenameSessionUseCase,
  createRequestPasswordResetUseCase,
  createResetPasswordUseCase,
  createRevokeOtherSessionsUseCase,
  createVerifyEmailUseCase,
} from '../application/index.js';
import {
  emptyDataResponseSchema,
  loginBodySchema,
  loginResponseSchema,
  logoutBodySchema,
  refreshBodySchema,
  refreshResponseSchema,
  regenerateRecoveryCodesResponseSchema,
  registerBodySchema,
  registerResponseSchema,
  renameSessionBodySchema,
  renameSessionResponseSchema,
  requestPasswordResetBodySchema,
  resetPasswordBodySchema,
  revokeOtherSessionsBodySchema,
  revokeOtherSessionsResponseSchema,
  verifyEmailBodySchema,
} from './schemas.js';

export interface AuthUseCases {
  registerUser: ReturnType<typeof createRegisterUserUseCase>;
  login: ReturnType<typeof createLoginUseCase>;
  refreshSession: ReturnType<typeof createRefreshSessionUseCase>;
  logout: ReturnType<typeof createLogoutUseCase>;
  revokeOtherSessions: ReturnType<typeof createRevokeOtherSessionsUseCase>;
  verifyEmail: ReturnType<typeof createVerifyEmailUseCase>;
  requestPasswordReset: ReturnType<typeof createRequestPasswordResetUseCase>;
  resetPassword: ReturnType<typeof createResetPasswordUseCase>;
  regenerateRecoveryCodes: ReturnType<typeof createRegenerateRecoveryCodesUseCase>;
}

/**
 * Thin HTTP layer — every handler validates via the Zod schema, delegates
 * to exactly one application-layer use case, and maps the result through
 * the shared response envelope. No business logic lives here (ARCHITECTURE.md §1).
 */
export function createAuthRoutes(useCases: AuthUseCases): FastifyPluginAsyncZod {
  return async function authRoutes(app) {
    app.post(
      '/auth/register',
      { schema: { body: registerBodySchema, response: { 201: registerResponseSchema } } },
      async (request, reply) => {
        const result = await useCases.registerUser(request.body);
        void reply.status(201).send(ok(result));
      },
    );

    app.post(
      '/auth/login',
      { schema: { body: loginBodySchema, response: { 200: loginResponseSchema } } },
      async (request, reply) => {
        const result = await useCases.login(request.body);
        void reply.status(200).send(
          ok({
            ...result,
            user: {
              ...result.user,
              emailVerifiedAt: result.user.emailVerifiedAt?.toISOString() ?? null,
            },
          }),
        );
      },
    );

    app.post(
      '/auth/refresh',
      { schema: { body: refreshBodySchema, response: { 200: refreshResponseSchema } } },
      async (request, reply) => {
        const result = await useCases.refreshSession(request.body);
        void reply.status(200).send(ok(result));
      },
    );

    app.post(
      '/auth/logout',
      { schema: { body: logoutBodySchema, response: { 200: emptyDataResponseSchema } } },
      async (request, reply) => {
        await useCases.logout(request.body);
        void reply.status(200).send(ok({}));
      },
    );

    app.get(
      '/auth/sessions',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          response: { 200: sessionListResponseSchema },
        },
      },
      async (request, reply) => {
        const sessions = await useCases.listSessions({ userId: requireUser(request).id });
        void reply.status(200).send(
          ok({
            sessions: sessions.map((session) => ({
              id: session.id,
              createdAt: session.createdAt.toISOString(),
              expiresAt: session.expiresAt.toISOString(),
            })),
          }),
        );
      },
    );

    app.post(
      '/auth/revoke-other-sessions',
      {
        schema: {
          body: revokeOtherSessionsBodySchema,
          response: { 200: revokeOtherSessionsResponseSchema },
        },
      },
      async (request, reply) => {
        const result = await useCases.revokeOtherSessions(request.body);
        void reply.status(200).send(ok(result));
      },
    );

    app.post(
      '/auth/session/rename',
      {
        schema: {
          body: renameSessionBodySchema,
          response: { 200: renameSessionResponseSchema },
        },
      },
      async (request, reply) => {
        const result = await useCases.renameSession(request.body);
        void reply.status(200).send(ok(result));
      },
    );

    app.post(
      '/auth/verify-email',
      { schema: { body: verifyEmailBodySchema, response: { 200: emptyDataResponseSchema } } },
      async (request, reply) => {
        await useCases.verifyEmail(request.body);
        void reply.status(200).send(ok({}));
      },
    );

    app.post(
      '/auth/request-password-reset',
      {
        schema: {
          body: requestPasswordResetBodySchema,
          response: { 200: emptyDataResponseSchema },
        },
      },
      async (request, reply) => {
        await useCases.requestPasswordReset(request.body);
        void reply.status(200).send(ok({}));
      },
    );

    app.post(
      '/auth/reset-password',
      { schema: { body: resetPasswordBodySchema, response: { 200: emptyDataResponseSchema } } },
      async (request, reply) => {
        await useCases.resetPassword(request.body);
        void reply.status(200).send(ok({}));
      },
    );

    app.post(
      '/auth/recovery-codes',
      {
        onRequest: [authenticate],
        schema: {
          security: [{ bearerAuth: [] }],
          response: { 201: regenerateRecoveryCodesResponseSchema },
        },
      },
      async (request, reply) => {
        const result = await useCases.regenerateRecoveryCodes({ userId: requireUser(request).id });
        void reply.status(201).send(ok(result));
      },
    );
  };
}
