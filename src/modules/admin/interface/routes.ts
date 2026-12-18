import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireRole, requireUser } from '../../../shared/http/index.js';
import type { AdminUser, AuditLogEntry, DisputeReviewItem } from '../domain/index.js';
import type {
  createAssignDisputeUseCase,
  createListAuditLogUseCase,
  createListOpenDisputesUseCase,
  createUpdateUserRoleUseCase,
} from '../application/index.js';
import {
  assignDisputeBodySchema,
  assignDisputeResponseSchema,
  disputeIdParamsSchema,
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
  listAuditLog: ReturnType<typeof createListAuditLogUseCase>;
  assignDispute: ReturnType<typeof createAssignDisputeUseCase>;
}

function serializeDispute(item: DisputeReviewItem) {
  return {
    chainDeliveryId: item.chainDeliveryId.toString(),
    status: item.status,
    raisedBy: item.raisedBy,
    raisedAt: item.raisedAt.toISOString(),
    evidenceCount: item.evidenceCount,
    assigneeId: item.assigneeId,
    assignmentVersion: item.assignmentVersion,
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
          description:
            'Requires ADMIN role. Optional `assigneeId` returns only disputes currently assigned to that administrator.',
          querystring: listOpenDisputesQuerySchema,
          response: { 200: listOpenDisputesResponseSchema },
        },
      },
      async (request, reply) => {
        const { limit: requestedLimit, after, assigneeId } = request.query;
        const { items, nextCursor, limit } = await useCases.listOpenDisputes({
          ...(requestedLimit !== undefined && { limit: requestedLimit }),
          ...(after !== undefined && { after }),
          ...(assigneeId !== undefined && { assigneeId }),
        });
        void reply.status(200).send(ok(items.map(serializeDispute), { limit, nextCursor }));
      },
    );

    app.post(
      '/admin/disputes/:chainDeliveryId/assignee',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Requires ADMIN role. Sets or clears (`assigneeId: null`) the dispute\'s assignee. ' +
            '`expectedVersion` must equal the `assignmentVersion` last read for this dispute; ' +
            'otherwise 409 CONFLICT and nothing changes. A non-ADMIN assignee is 400 VALIDATION_ERROR; ' +
            'an unknown dispute is 404 NOT_FOUND. Every successful change is audit-logged as ' +
            '`dispute.assignee_updated`.',
          params: disputeIdParamsSchema,
          body: assignDisputeBodySchema,
          response: { 200: assignDisputeResponseSchema },
        },
      },
      async (request, reply) => {
        const assignment = await useCases.assignDispute({
          actorId: requireUser(request).id,
          chainDeliveryId: BigInt(request.params.chainDeliveryId),
          assigneeId: request.body.assigneeId,
          expectedVersion: request.body.expectedVersion,
        });
        void reply.status(200).send(
          ok({
            chainDeliveryId: assignment.chainDeliveryId.toString(),
            assigneeId: assignment.assigneeId,
            assignmentVersion: assignment.assignmentVersion,
          }),
        );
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
