import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type {
  createCountEventTopicFrequencyUseCase,
  createGetIndexerHealthUseCase,
  TrackedContract,
} from '../application/index.js';
import { authenticate, ok, requireRole } from '../../../shared/http/index.js';
import {
  eventTopicFrequencyQuerySchema,
  eventTopicFrequencyResponseSchema,
  indexerHealthResponseSchema,
} from './schemas.js';

export interface IndexerRoutesDeps {
  getIndexerHealth: ReturnType<typeof createGetIndexerHealthUseCase>;
  trackedContracts: TrackedContract[];
  network: string;
  lagAlertThreshold: number;
}

/**
 * Deliberately outside `/api/v1` and unauthenticated, matching the
 * top-level `/health` convention (src/shared/http/routes/health.ts) — this
 * is an operational probe, not a business API endpoint.
 */
export function createIndexerHealthRoutes(deps: IndexerRoutesDeps): FastifyPluginAsyncZod {
  return async function indexerHealthRoutes(app) {
    app.get(
      '/health/indexer',
      {
        schema: {
          response: { 200: indexerHealthResponseSchema, 503: indexerHealthResponseSchema },
        },
      },
      async (_request, reply) => {
        const result = await deps.getIndexerHealth({
          network: deps.network,
          trackedContracts: deps.trackedContracts,
          lagAlertThreshold: deps.lagAlertThreshold,
        });

        const body = {
          status: result.healthy ? ('ok' as const) : ('degraded' as const),
          latestLedger: result.latestLedger,
          contracts: result.contracts,
        };

        void reply.status(result.healthy ? 200 : 503).send(body);
      },
    );
  };
}

export interface IndexerReportRoutesDeps {
  countEventTopicFrequency: ReturnType<typeof createCountEventTopicFrequencyUseCase>;
  network: string;
}

/**
 * Under `/api/v1` (registered with that prefix in `src/app.ts`), so it
 * inherits the usual envelope and auth, and is restricted to ADMIN because it
 * exposes operator-facing aggregate data about the indexer's stored events.
 */
export function createIndexerReportRoutes(deps: IndexerReportRoutesDeps): FastifyPluginAsyncZod {
  return async function indexerReportRoutes(app) {
    app.get(
      '/indexer/topic-frequency',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Requires ADMIN role. Counts stored events per contract and primary topic (topic[0]) for an inclusive ledger interval. Events with no topics are returned with `primaryTopic: null`.',
          querystring: eventTopicFrequencyQuerySchema,
          response: { 200: eventTopicFrequencyResponseSchema },
        },
      },
      async (request, reply) => {
        const { fromLedger, toLedger } = request.query;
        const items = await deps.countEventTopicFrequency({
          network: deps.network,
          fromLedger,
          toLedger,
        });
        void reply.status(200).send(ok(items));
      },
    );
  };
}
