import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireRole, requireUser } from '../../../shared/http/index.js';
import type { AdminUser, AuditLogEntry, DisputeReviewItem } from '../domain/index.js';
import type {
  createListAuditLogUseCase,
  createListOpenDisputesUseCase,
  createPreviewUserRoleChangeUseCase,
  createUpdateUserRoleUseCase,
} from '../application/index.js';
import {
  listAuditLogQuerySchema,
  listAuditLogResponseSchema,
  listOpenDisputesQuerySchema,
  listOpenDisputesResponseSchema,
  previewUserRoleChangeResponseSchema,
  updateUserRoleBodySchema,
  updateUserRoleResponseSchema,
  userIdParamsSchema,
} from './schemas.js';

export interface AdminUseCases {
  listOpenDisputes: ReturnType<typeof createListOpenDisputesUseCase>;
  previewUserRoleChange: ReturnType<typeof createPreviewUserRoleChangeUseCase>;
  updateUserRole: ReturnType<typeof createUpdateUserRoleUseCase>;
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
      '/admin/users/:id/role/preview',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Requires ADMIN role. Read-only: returns the current role of the target user and the effect of applying `role`, and writes neither user state nor audit-log records. Applying the change always revokes the target\'s sessions (`invalidatesAccessTokens`). Errors: 400 VALIDATION_ERROR (invalid id or role), 401 UNAUTHORIZED, 403 FORBIDDEN (own role, or not ADMIN), 404 NOT_FOUND (unknown user), 409 CONFLICT (would demote the last administrator).',
          params: userIdParamsSchema,
          body: updateUserRoleBodySchema,
          response: { 200: previewUserRoleChangeResponseSchema },
        },
      },
      async (request, reply) => {
        const preview = await useCases.previewUserRoleChange({
          actorId: requireUser(request).id,
          userId: request.params.id,
          role: request.body.role,
        });
        void reply.status(200).send(ok(preview));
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
