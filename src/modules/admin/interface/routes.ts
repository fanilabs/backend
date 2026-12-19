import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireRole } from '../../../shared/http/index.js';
import type { createCountAuditActionsByDayUseCase } from '../application/count-audit-actions-by-day.js';
import { auditActivityByDayQuerySchema, auditActivityByDayResponseSchema } from './schemas.js';

export interface AdminUseCases {
  countAuditActionsByDay: ReturnType<typeof createCountAuditActionsByDayUseCase>;
}

/** Every admin route is gated to `ADMIN`. */
const adminOnly = [authenticate, requireRole('ADMIN')];

export function createAdminRoutes(useCases: AdminUseCases): FastifyPluginAsyncZod {
  return async function adminRoutes(app) {
    app.get(
      '/admin/audit-log/activity-by-day',
      {
        preHandler: adminOnly,
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Requires ADMIN role. Counts audit-log entries per UTC calendar day for `from` (inclusive) to `to` (exclusive), both `YYYY-MM-DD`. Every day in the window is returned, including zero counts, oldest first. Returns 400 VALIDATION_ERROR when a date is malformed or not a real calendar date, when from is not before to, or when the window exceeds 90 days.',
          querystring: auditActivityByDayQuerySchema,
          response: { 200: auditActivityByDayResponseSchema },
        },
      },
      async (request, reply) => {
        const { from, to } = request.query;
        const days = await useCases.countAuditActionsByDay({
          from: new Date(`${from}T00:00:00.000Z`),
          to: new Date(`${to}T00:00:00.000Z`),
        });
        void reply.status(200).send(ok(days));
      },
    );
  };
}
