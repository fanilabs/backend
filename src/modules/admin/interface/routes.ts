import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireRole, requireUser } from '../../../shared/http/index.js';
import type { AdminUser, AuditLogEntry, DisputeReviewItem } from '../domain/index.js';
import type {
  createListAuditLogUseCase,
  createListOpenDisputesUseCase,
  createListRegistrationVerificationLagUseCase,
  createUpdateUserRoleUseCase,
} from '../application/index.js';
import {
  listAuditLogQuerySchema,
  listAuditLogResponseSchema,
  listOpenDisputesQuerySchema,
  listOpenDisputesResponseSchema,
  listRegistrationVerificationLagQuerySchema,
  listRegistrationVerificationLagResponseSchema,
  updateUserRoleBodySchema,
  updateUserRoleResponseSchema,
  userIdParamsSchema,
} from './schemas.js';

export interface AdminUseCases {
  listOpenDisputes: ReturnType<typeof createListOpenDisputesUseCase>;
  updateUserRole: ReturnType<typeof createUpdateUserRoleUseCase>;
  listAuditLog: ReturnType<typeof createListAuditLogUseCase>;
  listRegistrationVerificationLag: ReturnType<typeof createListRegistrationVerificationLagUseCase>;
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
          reason: request.body.reason,
        });
        void reply.status(200).send(ok(serializeUser(user)));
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

    app.get(
      '/admin/registrations/verification-lag',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Requires ADMIN role. Per UTC signup-day cohort: registered, verified and outstanding (unverified) account counts, plus median and average seconds from account creation to email verification over verified accounts only.',
          querystring: listRegistrationVerificationLagQuerySchema,
          response: { 200: listRegistrationVerificationLagResponseSchema },
        },
      },
      async (request, reply) => {
        const { days } = request.query;
        const result = await useCases.listRegistrationVerificationLag({
          ...(days !== undefined && { days }),
        });
        void reply
          .status(200)
          .send(ok(result.cohorts, { days: result.days, asOf: result.asOf.toISOString() }));
      },
    );
  };
}
