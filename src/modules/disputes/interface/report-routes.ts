import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireRole } from '../../../shared/http/index.js';
import { reviewerReportErrors } from '../../../shared/validation/reviewer-report.js';
import type { createDisputeReports } from '../application/dispute-reports.js';
import { disputeSummaryQuerySchema, resolutionTimesResponseSchema } from './schemas.js';

export function createDisputeReportRoutes(
  reports: ReturnType<typeof createDisputeReports>,
): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/disputes/reports/resolution-times', {
      onRequest: [authenticate, requireRole('ADMIN')],
      schema: {
        security: [{ bearerAuth: [] }],
        querystring: disputeSummaryQuerySchema,
        response: { 200: resolutionTimesResponseSchema, ...reviewerReportErrors },
      },
    }, async (_request, reply) => {
      void reply.send(ok(await reports.summarizeResolutionTimes()));
    });
  };
}
