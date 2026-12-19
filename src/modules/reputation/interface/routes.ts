import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok } from '../../../shared/http/index.js';
import type { DriverProfile } from '../domain/index.js';
import type {
  createBuildReputationTransactionsUseCases,
  createGetDriverProfileUseCase,
  createListDriverProfilesUseCase,
} from '../application/index.js';
import {
  driverAddressParamsSchema,
  driverCargoExperienceResponseSchema,
  driverFleetAffiliationsResponseSchema,
  getDriverProfileResponseSchema,
  listDriverProfilesQuerySchema,
  listDriverProfilesResponseSchema,
  registerDriverBodySchema,
  tierKycCoverageQuerySchema,
  tierKycCoverageResponseSchema,
  transactionResponseSchema,
  updateDriverKycStatusBodySchema,
} from './schemas.js';

export interface ReputationUseCases {
  getDriverProfile: ReturnType<typeof createGetDriverProfileUseCase>;
  listDriverProfiles: ReturnType<typeof createListDriverProfilesUseCase>;
  buildTransactions: ReturnType<typeof createBuildReputationTransactionsUseCases>;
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

export function createReputationRoutes(useCases: ReputationUseCases): FastifyPluginAsyncZod {
  return async function reputationRoutes(app) {
    app.get('/drivers', { schema: { querystring: listDriverProfilesQuerySchema, response: { 200: listDriverProfilesResponseSchema } } }, async (request, reply) => {
      const page = await useCases.listDriverProfiles(request.query);
      void reply.status(200).send(ok({ items: page.items.map(serializeDriverProfile), nextCursor: page.nextCursor }));
    });

    app.get(
      '/drivers/kyc-coverage',
      {
        schema: {
          querystring: tierKycCoverageQuerySchema,
          response: { 200: tierKycCoverageResponseSchema },
        },
      },
      async (request, reply) => {
        const tiers = request.query.tiers;
        const coverage = await Promise.all(
          tiers.map(async (tier) => {
            const page = await useCases.listDriverProfiles({ tier, limit: 1000 });
            let verified = 0;
            let unverified = 0;
            for (const profile of page.items) {
              if (profile.kycVerified) {
                verified += 1;
              } else {
                unverified += 1;
              }
            }
            return { tier, verified, unverified };
          }),
        );
        void reply.status(200).send(ok({ tiers: coverage }));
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
      '/drivers/:address/fleet-affiliations',
      {
        schema: {
          params: driverAddressParamsSchema,
          response: { 200: driverFleetAffiliationsResponseSchema },
        },
      },
      async (request, reply) => {
        const profile = await useCases.getDriverProfile({ address: request.params.address });
        const affiliations = (profile.fleetMemberships ?? [])
          .filter((membership) => membership.status === 'accepted')
          .map((membership) => ({
            fleetId: membership.fleetId,
            acceptedAt: membership.acceptedAt.toISOString(),
          }));
        void reply.status(200).send(ok({ address: profile.address, affiliations }));
      },
    );

    app.get(
      '/drivers/:address/cargo-experience',
      {
        schema: {
          params: driverAddressParamsSchema,
          response: { 200: driverCargoExperienceResponseSchema },
        },
      },
      async (request, reply) => {
        const profile = await useCases.getDriverProfile({ address: request.params.address });
        const completedByCategory = new Map<string, number>();
        for (const delivery of profile.completedDeliveries ?? []) {
          if (delivery.status !== 'completed') {
            continue;
          }
          const category = delivery.cargoCategory;
          completedByCategory.set(category, (completedByCategory.get(category) ?? 0) + 1);
        }
        const categories = Array.from(completedByCategory.entries())
          .map(([cargoCategory, completedDeliveries]) => ({ cargoCategory, completedDeliveries }))
          .sort((a, b) => b.completedDeliveries - a.completedDeliveries || a.cargoCategory.localeCompare(b.cargoCategory));
        void reply.status(200).send(ok({ address: profile.address, categories }));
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
