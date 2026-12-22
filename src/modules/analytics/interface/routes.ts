import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { getConfig } from '../../../shared/config/index.js';
import { authenticate, ok, requireRole } from '../../../shared/http/index.js';
import type {
  createGetCompletionRateUseCase,
  createGetDisputeIncidenceByWeightBandUseCase,
  createGetDisputeRateUseCase,
  createGetDriverTierDistributionUseCase,
  createGetFragileCompletionRateUseCase,
  createGetGmvUseCase,
  createGetNewRecipientsUseCase,
  createGetFundingDelayReportUseCase,
} from '../application/index.js';
import {
  completionRateResponseSchema,
  disputeIncidenceByWeightBandResponseSchema,
  disputeRateResponseSchema,
  driverTierDistributionResponseSchema,
  fragileCompletionRateResponseSchema,
  fundingDelayReportResponseSchema,
  gmvResponseSchema,
  newRecipientsResponseSchema,
  rateWindowQuerySchema,
} from './schemas.js';

export interface AnalyticsUseCases {
  getGmv: ReturnType<typeof createGetGmvUseCase>;
  getCompletionRate: ReturnType<typeof createGetCompletionRateUseCase>;
  getDisputeRate: ReturnType<typeof createGetDisputeRateUseCase>;
  getDriverTierDistribution: ReturnType<typeof createGetDriverTierDistributionUseCase>;
  getNewRecipients: ReturnType<typeof createGetNewRecipientsUseCase>;
  getFragileCompletionRate: ReturnType<typeof createGetFragileCompletionRateUseCase>;
  getFundingDelayReport: ReturnType<typeof createGetFundingDelayReportUseCase>;
}

/**
 * Every route here is gated to `ADMIN` — unlike other modules' single-
 * resource `GET`s (which mirror public on-chain state, "like a block
 * explorer" per `API_REFERENCE.md`), these are value-added aggregate
 * business metrics this backend computes, not a mirror of any single
 * public on-chain fact, and GMV/dispute-rate in particular are the kind
 * of platform-revenue-adjacent numbers a real deployment wouldn't want
 * publicly exposed.
 */
const adminOnly = [authenticate, requireRole('ADMIN')];

export function createAnalyticsRoutes(useCases: AnalyticsUseCases): FastifyPluginAsyncZod {
  /**
   * Mirrors the read-through cache TTL in the infrastructure layer
   * (`infrastructure/cached-analytics-reader.ts`) so an admin dashboard can
   * also cache these responses client-side instead of re-fetching on every
   * render within the same staleness window. `private` — these are
   * `ADMIN`-gated business metrics, never meant for a shared/proxy cache.
   * Computed lazily (not at module load) so config parsing stays lazy too.
   */
  const cacheControlHeader = `private, max-age=${getConfig().ANALYTICS_CACHE_TTL_SECONDS}`;

  return async function analyticsRoutes(app) {
    app.get(
      '/analytics/gmv',
      {
        preHandler: adminOnly,
        schema: {
          security: [{ bearerAuth: [] }],
          description: 'Requires ADMIN role.',
          response: { 200: gmvResponseSchema },
        },
      },
      async (_request, reply) => {
        const rows = await useCases.getGmv();
        void reply
          .header('Cache-Control', cacheControlHeader)
          .status(200)
          .send(
            ok(
              rows.map((row) => ({
                token: row.token,
                releasedAmount: row.releasedAmount.toString(),
                releasedCount: row.releasedCount,
              })),
            ),
          );
      },
    );

    app.get(
      '/analytics/completion-rate',
      {
        preHandler: adminOnly,
        schema: {
          security: [{ bearerAuth: [] }],
          description: 'Requires ADMIN role. Rates use current indexed status for deliveries created in the UTC window [from, to); not historical snapshots.',
          querystring: rateWindowQuerySchema,
          response: { 200: completionRateResponseSchema },
        },
      },
      async (request, reply) => {
        void reply
          .header('Cache-Control', cacheControlHeader)
          .status(200)
          .send(ok(await useCases.getCompletionRate({ from: request.query.from ? new Date(request.query.from) : undefined, to: request.query.to ? new Date(request.query.to) : undefined })));
      },
    );

    app.get(
      '/analytics/dispute-rate',
      {
        preHandler: adminOnly,
        schema: {
          security: [{ bearerAuth: [] }],
          description: 'Requires ADMIN role. Disputes are counted for deliveries created in the UTC window [from, to); not historical snapshots.',
          querystring: rateWindowQuerySchema,
          response: { 200: disputeRateResponseSchema },
        },
      },
      async (request, reply) => {
        void reply
          .header('Cache-Control', cacheControlHeader)
          .status(200)
          .send(ok(await useCases.getDisputeRate({ from: request.query.from ? new Date(request.query.from) : undefined, to: request.query.to ? new Date(request.query.to) : undefined })));
      },
    );

    app.get(
      '/analytics/driver-tiers',
      {
        preHandler: adminOnly,
        schema: {
          security: [{ bearerAuth: [] }],
          description: 'Requires ADMIN role.',
          response: { 200: driverTierDistributionResponseSchema },
        },
      },
      async (request, reply) => {
        void reply
          .header('Cache-Control', cacheControlHeader)
          .status(200)
          .send(ok(await useCases.getDriverTierDistribution()));
      },
    );

    app.get(
      '/analytics/new-recipients',
      {
        preHandler: adminOnly,
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Requires ADMIN role. Counts wallets whose first recorded shipment falls within the UTC window [from, to). Recipients with any earlier shipment are excluded. Returns 400 for invalid window parameters.',
          querystring: rateWindowQuerySchema,
          response: { 200: newRecipientsResponseSchema },
        },
      },
      async (request, reply) => {
        void reply
          .header('Cache-Control', cacheControlHeader)
          .status(200)
          .send(
            ok(
              await useCases.getNewRecipients({
                from: request.query.from ? new Date(request.query.from) : undefined,
                to: request.query.to ? new Date(request.query.to) : undefined,
              }),
            ),
          );
      },
    );

    app.get(
      '/analytics/fragile-completion-rate',
      {
        preHandler: adminOnly,
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Requires ADMIN role. Compares delivered and total counts for fragile and non-fragile shipments created in the UTC window [from, to). Uses current indexed status; not historical snapshots. Returns 400 for invalid window parameters.',
          querystring: rateWindowQuerySchema,
          response: { 200: fragileCompletionRateResponseSchema },
        },
      },
      async (request, reply) => {
        void reply
          .header('Cache-Control', cacheControlHeader)
          .status(200)
          .send(
            ok(
              await useCases.getFragileCompletionRate({
                from: request.query.from ? new Date(request.query.from) : undefined,
                to: request.query.to ? new Date(request.query.to) : undefined,
              }),
            ),
          );
      },
    );

    app.get(
      '/analytics/funding-delay',
      {
        preHandler: adminOnly,
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Requires ADMIN role. Joins escrow and delivery chain creation times to measure elapsed time to funding. Unfunded shipments are reported separately from zero-delay funding.',
          response: { 200: fundingDelayReportResponseSchema },
        },
      },
      async (_request, reply) => {
        void reply
          .header('Cache-Control', cacheControlHeader)
          .status(200)
          .send(ok(await useCases.getFundingDelayReport()));
      },
    );
  };
}
