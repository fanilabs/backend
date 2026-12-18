import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireRole, requireUser } from '../../../shared/http/index.js';
import type {
  AdminUser,
  AuditLogEntry,
  DisputeReviewItem,
  DisputeReviewNote,
} from '../domain/index.js';
import type {
  createAddDisputeReviewNoteUseCase,
  createListAuditLogUseCase,
  createListOpenDisputesUseCase,
  createUpdateUserRoleUseCase,
} from '../application/index.js';
import {
  addDisputeReviewNoteBodySchema,
  addDisputeReviewNoteResponseSchema,
  disputeParamsSchema,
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
  addDisputeReviewNote: ReturnType<typeof createAddDisputeReviewNoteUseCase>;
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

function serializeDisputeReviewNote(note: DisputeReviewNote) {
  return {
    id: note.id,
    chainDeliveryId: note.chainDeliveryId.toString(),
    authorId: note.authorId,
    authorLabel: note.authorLabel,
    body: note.body,
    createdAt: note.createdAt.toISOString(),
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

    /**
     * Private review notes: visible only to admins. Dispute participant
     * endpoints never read this table, so the note never reaches them.
     * Errors: 400 for an invalid chainDeliveryId or an empty/oversized body;
     * 401/403 for missing or non-admin credentials; 404 when no dispute has
     * that chainDeliveryId.
     */
    app.post(
      '/admin/disputes/:chainDeliveryId/notes',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Requires ADMIN role. Attaches a private, timestamped review note to a dispute; the author is the calling admin. Notes are never returned by participant-facing endpoints. Responds 400 on an invalid chainDeliveryId or a body that is empty or longer than 2000 characters, and 404 if no dispute has that chainDeliveryId.',
          params: disputeParamsSchema,
          body: addDisputeReviewNoteBodySchema,
          response: { 201: addDisputeReviewNoteResponseSchema },
        },
      },
      async (request, reply) => {
        const note = await useCases.addDisputeReviewNote({
          actorId: requireUser(request).id,
          chainDeliveryId: request.params.chainDeliveryId,
          body: request.body.body,
        });
        void reply.status(201).send(ok(serializeDisputeReviewNote(note)));
      },
    );
  };
}
