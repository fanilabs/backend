import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { authenticate, ok } from '../../../shared/http/index.js';
import type { DriverProfile } from '../domain/index.js';
import type {
  createBuildReputationTransactionsUseCases,
  createCompareDriverProfilesUseCase,
  createGetDriverProfileUseCase,
  createListDriverProfilesUseCase,
  type DriverProfileComparisonSide,
} from '../application/index.js';
import {
  compareDriverProfilesQuerySchema,
  compareDriverProfilesResponseSchema,
  driverAddressParamsSchema,
  getDriverProfileResponseSchema,
  listDriverProfilesQuerySchema,
  listDriverProfilesResponseSchema,
  registerDriverBodySchema,
  transactionResponseSchema,
  updateDriverKycStatusBodySchema,
} from './schemas.js';

export interface ReputationUseCases {
  getDriverProfile: ReturnType<typeof createGetDriverProfileUseCase>;
  listDriverProfiles: ReturnType<typeof createListDriverProfilesUseCase>;
  compareDriverProfiles: ReturnType<typeof createCompareDriverProfilesUseCase>;
  buildTransactions: ReturnType<typeof createBuildReputationTransactionsUseCases>;
}

const SCORE_BUCKET_SIZE = 10;
const SCORE_BUCKET_COUNT = 100 / SCORE_BUCKET_SIZE;

const LEADERBOARD_DEFAULT_LIMIT = 10;
const LEADERBOARD_MAX_LIMIT = 100;

const leaderboardQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(LEADERBOARD_MAX_LIMIT)
    .default(LEADERBOARD_DEFAULT_LIMIT),
});

const leaderboardEntrySchema = z.object({
  rank: z.number().int().positive(),
  address: z.string(),
  deliveriesCompleted: z.number().int().nonnegative(),
  tier: z.string(),
  reputationScore: z.number(),
  registeredAt: z.string(),
});

const leaderboardResponseSchema = z.object({
  items: z.array(leaderboardEntrySchema),
});

export interface ScoreBucket {
  min: number;
  max: number;
  count: number;
}

export interface TierScoreDistribution {
  tier: DriverProfile['tier'];
  total: number;
  buckets: ScoreBucket[];
}

export interface DriverDeliveryDivergence {
  address: string;
  canonicalDeliveriesCompleted: number;
  legacyDeliveriesCompleted: number;
  /** Signed difference: canonical minus legacy. */
  difference: number;
  absoluteDifference: number;
  authoritativeCounter: 'canonical';
}

export interface DriverLeaderboardEntry {
  rank: number;
  address: string;
  deliveriesCompleted: number;
  tier: DriverProfile['tier'];
  reputationScore: number;
  registeredAt: string;
}

/**
 * Bucket reputation scores into half-open intervals [min, max) so a score on a
 * boundary is counted in exactly one bucket. The final bucket is inclusive of
 * the maximum score (100).
 */
export function bucketScoresByTier(profiles: DriverProfile[]): TierScoreDistribution[] {
  const byTier = new Map<DriverProfile['tier'], number[]>();
  for (const profile of profiles) {
    const scores = byTier.get(profile.tier) ?? [];
    scores.push(profile.reputationScore);
    byTier.set(profile.tier, scores);
  }

  const distributions: TierScoreDistribution[] = [];
  for (const [tier, scores] of byTier) {
    const buckets: ScoreBucket[] = [];
    for (let i = 0; i < SCORE_BUCKET_COUNT; i += 1) {
      const min = i * SCORE_BUCKET_SIZE;
      const max = min + SCORE_BUCKET_SIZE;
      const isLast = i === SCORE_BUCKET_COUNT - 1;
      const count = scores.filter((score) =>
        isLast ? score >= min && score <= max : score >= min && score < max,
      ).length;
      buckets.push({ min, max, count });
    }
    distributions.push({ tier, total: scores.length, buckets });
  }

  return distributions;
}

/**
 * Compute the divergence between the canonical delivery counter and the legacy
 * projection for each driver, ordered by absolute difference descending. The
 * canonical counter is always the authoritative source of truth.
 */
export function computeDeliveryDivergence(
  profiles: DriverProfile[],
): DriverDeliveryDivergence[] {
  return profiles
    .map((profile) => {
      const difference = profile.deliveriesCompleted - profile.legacyDeliveriesCompleted;
      return {
        address: profile.address,
        canonicalDeliveriesCompleted: profile.deliveriesCompleted,
        legacyDeliveriesCompleted: profile.legacyDeliveriesCompleted,
        difference,
        absoluteDifference: Math.abs(difference),
        authoritativeCounter: 'canonical' as const,
      };
    })
    .sort((a, b) => b.absoluteDifference - a.absoluteDifference);
}

/**
 * Rank drivers by canonical completed deliveries (descending) with a stable
 * tie-breaker on driver address so equal counts produce a deterministic order.
 * Legacy completion counters are intentionally ignored.
 */
export function rankDriversByCompletedDeliveries(
  profiles: DriverProfile[],
  limit: number,
): DriverLeaderboardEntry[] {
  return [...profiles]
    .sort((a, b) => {
      if (b.deliveriesCompleted !== a.deliveriesCompleted) {
        return b.deliveriesCompleted - a.deliveriesCompleted;
      }
      return a.address.localeCompare(b.address);
    })
    .slice(0, limit)
    .map((profile, index) => ({
      rank: index + 1,
      address: profile.address,
      deliveriesCompleted: profile.deliveriesCompleted,
      tier: profile.tier,
      reputationScore: profile.reputationScore,
      registeredAt: profile.registeredAt.toISOString(),
    }));
}

function serializeDriverProfile(profile: DriverProfile) {
  return {
    id: profile.id,
    address: profile.address,
    reputationScore: profile.reputationScore,
    tier: profile.tier,
    kycVerified: profile.kycVerified,
    deliveriesCompleted: profile.deliveriesCompleted,
    legacyDeliveriesCompleted: profile.legacyDeliveriesCompleted,
    registeredAt: profile.registeredAt.toISOString(),
  };
}

function serializeDriverComparisonSide(side: DriverProfileComparisonSide) {
  const { profile } = side;
  return {
    address: side.address,
    profile: profile
      ? {
          reputationScore: profile.reputationScore,
          tier: profile.tier,
          kycVerified: profile.kycVerified,
          deliveriesCompleted: profile.deliveriesCompleted,
          legacyDeliveriesCompleted: profile.legacyDeliveriesCompleted,
        }
      : null,
  };
}

export function createReputationRoutes(useCases: ReputationUseCases): FastifyPluginAsyncZod {
  return async function reputationRoutes(app) {
    app.get('/drivers', { schema: { querystring: listDriverProfilesQuerySchema, response: { 200: listDriverProfilesResponseSchema } } }, async (request, reply) => {
      const page = await useCases.listDriverProfiles(request.query);
      void reply.status(200).send(ok({ items: page.items.map(serializeDriverProfile), nextCursor: page.nextCursor }));
    });

    app.get(
      '/drivers/compare',
      {
        schema: {
          querystring: compareDriverProfilesQuerySchema,
          response: { 200: compareDriverProfilesResponseSchema },
        },
      },
      async (request, reply) => {
        const comparison = await useCases.compareDriverProfiles({
          left: request.query.left,
          right: request.query.right,
        });
        void reply.status(200).send(
          ok({
            left: serializeDriverComparisonSide(comparison.left),
            right: serializeDriverComparisonSide(comparison.right),
          }),
        );
      },
    );

    app.get(
      '/drivers/:address/reputation',
      {
        schema: {
          params: driverAddressParamsSchema,
          response: { 200: getDriverProfileResponseSchema },
        },
      },
      async (request, reply) => {
        const profile = await useCases.getDriverProfile({ address: request.params.address });
        void reply.status(200).send(ok(serializeDriverProfile(profile)));
      },
    );

    app.get(
      '/drivers/reputation/distribution',
      {
        schema: {
          response: { 200: getDriverProfileResponseSchema },
        },
      },
      async (request, reply) => {
        const page = await useCases.listDriverProfiles({ limit: 1000 });
        const distribution = bucketScoresByTier(page.items);
        void reply.status(200).send(ok({ distribution }));
      },
    );

    app.get(
      '/drivers/reputation/divergence',
      {
        schema: {
          response: { 200: getDriverProfileResponseSchema },
        },
      },
      async (request, reply) => {
        const page = await useCases.listDriverProfiles({ limit: 1000 });
        const divergence = computeDeliveryDivergence(page.items);
        void reply.status(200).send(ok({ divergence }));
      },
    );

    app.get(
      '/drivers/reputation/leaderboard',
      {
        schema: {
          querystring: leaderboardQuerySchema,
          response: { 200: leaderboardResponseSchema },
        },
      },
      async (request, reply) => {
        const page = await useCases.listDriverProfiles({ limit: 1000 });
        const items = rankDriversByCompletedDeliveries(page.items, request.query.limit);
        void reply.status(200).send(ok({ items }));
      },
    );

    app.post(
      '/transactions/build/register-driver',
      {
        onRequest: [authenticate],
        schema: {
          security: [{ bearerAuth: [] }],
          body: registerDriverBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildRegisterDriverTransaction(
          request.body,
        );
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/update-driver-kyc-status',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          body: updateDriverKycStatusBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildUpdateDriverKycStatusTransaction(
          request.body,
        );
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );
  };
}

