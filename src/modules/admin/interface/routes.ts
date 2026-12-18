import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireRole, requireUser } from '../../../shared/http/index.js';
import type {
  AdminUser,
  AuditLogEntry,
  DisputeReviewItem,
  TemporaryRoleGrant,
} from '../domain/index.js';
import type {
  createGrantTemporaryRoleUseCase,
  createListAuditLogUseCase,
  createListOpenDisputesUseCase,
  createUpdateUserRoleUseCase,
} from '../application/index.js';
import {
  grantTemporaryRoleBodySchema,
  grantTemporaryRoleResponseSchema,
  listAuditLogQuerySchema,
  listAuditLogResponseSchema,
  listOpenDisputesQuerySchema,
  listOpenDisputesResponseSchema,
  updateUserRoleBodySchema,
  updateUserRoleResponseSchema,
  userIdParamsSchema,
} from './schemas.js';

export interface AdminUseCases {
  listOpenDisputes: ReturnType<typeof createListOpenDisputesUseCase>;
  updateUserRole: ReturnType<typeof createUpdateUserRoleUseCase>;
  grantTemporaryRole: ReturnType<typeof createGrantTemporaryRoleUseCase>;
  listAuditLog: ReturnType<typeof createListAuditLogUseCase>;
}

function serializeDispute(item: DisputeReviewItem) {
  return {
    chainDeliveryId: item.chainDeliveryId.toString(),
    status: item.status,
    raisedBy: item.raisedBy,
    raisedAt: item.raisedAt.toISOString(),
    evidenceCount: item.evidenceCount,
  };
}

function serializeUser(user: AdminUser) {
  return { id: user.id, email: user.email, role: user.role };
}

function serializeTemporaryRoleGrant(grant: TemporaryRoleGrant) {
  return {
    id: grant.id,
    userId: grant.userId,
    role: grant.role,
    fallbackRole: grant.fallbackRole,
    expiresAt: grant.expiresAt.toISOString(),
    status: grant.status,
  };
}

function serializeAuditLogEntry(entry: AuditLogEntry) {
  return {
    id: entry.id,
    actorId: entry.actorId,
    actorLabel: entry.actorLabel,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    metadata: entry.metadata,
    createdAt: entry.createdAt.toISOString(),
  };
}

const adminOnly = [authenticate, requireRole('ADMIN')];

export function createAdminRoutes(useCases: AdminUseCases): FastifyPluginAsyncZod {
  return async function adminRoutes(app) {
    app.get(
      '/admin/disputes',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description: 'Requires ADMIN role.',
          querystring: listOpenDisputesQuerySchema,
          response: { 200: listOpenDisputesResponseSchema },
        },
      },
      async (request, reply) => {
        const { limit: requestedLimit, after } = request.query;
        const { items, nextCursor, limit } = await useCases.listOpenDisputes({
          ...(requestedLimit !== undefined && { limit: requestedLimit }),
          ...(after !== undefined && { after }),
        });
        void reply.status(200).send(ok(items.map(serializeDispute), { limit, nextCursor }));
      },
    );

    app.post(
      '/admin/users/:id/role',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description: 'Requires ADMIN role.',
          params: userIdParamsSchema,
          body: updateUserRoleBodySchema,
          response: { 200: updateUserRoleResponseSchema },
        },
      },
      async (request, reply) => {
        const user = await useCases.updateUserRole({
          actorId: requireUser(request).id,
          userId: request.params.id,
          role: request.body.role,
        });
        void reply.status(200).send(ok(serializeUser(user)));
      },
    );

    app.post(
      '/admin/users/:id/temporary-role',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description: [
            'Requires ADMIN role. Sets `role` now and reverts to `fallbackRole` at `expiresAt`',
            '(ISO-8601 UTC, must be in the future). Replaces any active temporary grant for the user.',
            'A manual role change made after the grant cancels the scheduled revert.',
            'Errors: 400 VALIDATION_ERROR (malformed body, `fallbackRole` equal to `role`, or',
            '`expiresAt` not in the future); 403 FORBIDDEN (own account); 404 NOT_FOUND (unknown',
            'user); 409 CONFLICT (last administrator demoted).',
          ].join(' '),
          params: userIdParamsSchema,
          body: grantTemporaryRoleBodySchema,
          response: { 200: grantTemporaryRoleResponseSchema },
        },
      },
      async (request, reply) => {
        const { grant } = await useCases.grantTemporaryRole({
          actorId: requireUser(request).id,
          userId: request.params.id,
          role: request.body.role,
          fallbackRole: request.body.fallbackRole,
          expiresAt: new Date(request.body.expiresAt),
        });
        void reply.status(200).send(ok(serializeTemporaryRoleGrant(grant)));
      },
    );

    app.get(
      '/admin/audit-log',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description: 'Requires ADMIN role.',
          querystring: listAuditLogQuerySchema,
          response: { 200: listAuditLogResponseSchema },
        },
      },
      async (request, reply) => {
        const { limit, before, actorId, action } = request.query;
        const filters: { actorId?: string; action?: string } = {};
        if (actorId !== undefined) filters.actorId = actorId;
        if (action !== undefined) filters.action = action;
        const {
          items,
          nextCursor,
          limit: appliedLimit,
          totalCount,
        } = await useCases.listAuditLog({
          ...(limit !== undefined && { limit }),
          ...(before !== undefined && { before }),
          ...(Object.keys(filters).length > 0 && { filters }),
        });
        void reply
          .status(200)
          .send(
            ok(items.map(serializeAuditLogEntry), { limit: appliedLimit, nextCursor, totalCount }),
          );
      },
    );
  };
}
