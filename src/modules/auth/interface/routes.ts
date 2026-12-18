import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireRole, requireUser } from '../../../shared/http/index.js';
import type {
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
} from '../application/index.js';
import {
  authenticateServiceCredentialBodySchema,
  authenticateServiceCredentialResponseSchema,
  emptyDataResponseSchema,
  issueServiceCredentialBodySchema,
  issueServiceCredentialResponseSchema,
  loginBodySchema,
  loginResponseSchema,
  logoutBodySchema,
  refreshBodySchema,
  refreshResponseSchema,
  registerBodySchema,
  registerResponseSchema,
  requestPasswordResetBodySchema,
  resetPasswordBodySchema,
  serviceCredentialIdParamsSchema,
  verifyEmailBodySchema,
} from './schemas.js';

export interface AuthUseCases {
  registerUser: ReturnType<typeof createRegisterUserUseCase>;
  login: ReturnType<typeof createLoginUseCase>;
  refreshSession: ReturnType<typeof createRefreshSessionUseCase>;
  logout: ReturnType<typeof createLogoutUseCase>;
  verifyEmail: ReturnType<typeof createVerifyEmailUseCase>;
  requestPasswordReset: ReturnType<typeof createRequestPasswordResetUseCase>;
  resetPassword: ReturnType<typeof createResetPasswordUseCase>;
  issueServiceCredential: ReturnType<typeof createIssueServiceCredentialUseCase>;
  revokeServiceCredential: ReturnType<typeof createRevokeServiceCredentialUseCase>;
  authenticateServiceCredential: ReturnType<typeof createAuthenticateServiceCredentialUseCase>;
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
      '/auth/service-credentials',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Requires ADMIN role. Issues a scoped, expiring machine credential; the token is returned only once. ' +
            'Errors: 400 VALIDATION_ERROR (bad body, or expiresAt not in the future / more than 365 days out), ' +
            '401 UNAUTHORIZED, 403 FORBIDDEN.',
          body: issueServiceCredentialBodySchema,
          response: { 201: issueServiceCredentialResponseSchema },
        },
      },
      async (request, reply) => {
        const result = await useCases.issueServiceCredential({
          actorId: requireUser(request).id,
          name: request.body.name,
          scopes: request.body.scopes,
          expiresAt: new Date(request.body.expiresAt),
        });
        void reply.status(201).send(
          ok({
            id: result.id,
            name: result.name,
            scopes: result.scopes,
            expiresAt: result.expiresAt.toISOString(),
            token: result.token,
          }),
        );
      },
    );

    app.delete(
      '/auth/service-credentials/:id',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Requires ADMIN role. Revokes one machine credential; sibling credentials are unaffected. ' +
            'Idempotent for already-revoked credentials. Errors: 401 UNAUTHORIZED, 403 FORBIDDEN, 404 NOT_FOUND.',
          params: serviceCredentialIdParamsSchema,
          response: { 200: emptyDataResponseSchema },
        },
      },
      async (request, reply) => {
        await useCases.revokeServiceCredential({ id: request.params.id });
        void reply.status(200).send(ok({}));
      },
    );

    app.post(
      '/auth/service-credentials/authenticate',
      {
        schema: {
          description:
            'Presents a machine credential and returns its identity and scopes. ' +
            'Errors: 400 VALIDATION_ERROR, 401 UNAUTHORIZED (unknown, revoked, or expired credential).',
          body: authenticateServiceCredentialBodySchema,
          response: { 200: authenticateServiceCredentialResponseSchema },
        },
      },
      async (request, reply) => {
        const result = await useCases.authenticateServiceCredential(request.body);
        void reply.status(200).send(
          ok({
            id: result.id,
            name: result.name,
            scopes: result.scopes,
            expiresAt: result.expiresAt.toISOString(),
          }),
        );
      },
    );
  };
}
