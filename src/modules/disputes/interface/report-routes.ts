import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireRole } from '../../../shared/http/index.js';
import { reviewerReportErrors } from '../../../shared/validation/reviewer-report.js';
import type { createDisputeReports } from '../application/dispute-reports.js';
import {
  disputeAwardCountsResponseSchema,
  disputeSummaryQuerySchema,
  evidenceQueueQuerySchema,
  evidenceQueueResponseSchema,
  resolutionTimesResponseSchema,
} from './schemas.js';

export function createDisputeReportRoutes(
  reports: ReturnType<typeof createDisputeReports>,
): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/disputes/reports/award-splits', {
      onRequest: [authenticate, requireRole('ADMIN')],
      schema: {
        security: [{ bearerAuth: [] }],
        querystring: disputeSummaryQuerySchema,
        response: { 200: disputeAwardCountsResponseSchema, ...reviewerReportErrors },
      },
    }, async (_request, reply) => {
      void reply.send(ok(await reports.countAwards()));
    });

    app.get('/disputes/reports/waiting-for-evidence', {
      onRequest: [authenticate, requireRole('ADMIN')],
      schema: {
        security: [{ bearerAuth: [] }],
        querystring: evidenceQueueQuerySchema,
        response: { 200: evidenceQueueResponseSchema, ...reviewerReportErrors },
      },
    }, async (request, reply) => {
      void reply.send(ok(await reports.listWithoutEvidence(request.query)));
    });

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
