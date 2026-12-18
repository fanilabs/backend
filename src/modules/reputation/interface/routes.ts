import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok } from '../../../shared/http/index.js';
import type { DriverProfile } from '../domain/index.js';
import type {
  createBuildReputationTransactionsUseCases,
  createGetDriverProfileUseCase,
  createGetDriverScorePercentileUseCase,
  createListDriverProfilesUseCase,
} from '../application/index.js';
import {
  driverAddressParamsSchema,
  getDriverProfileResponseSchema,
  getDriverScorePercentileResponseSchema,
  listDriverProfilesQuerySchema,
  listDriverProfilesResponseSchema,
  registerDriverBodySchema,
  transactionResponseSchema,
  updateDriverKycStatusBodySchema,
} from './schemas.js';

export interface ReputationUseCases {
  getDriverProfile: ReturnType<typeof createGetDriverProfileUseCase>;
  getDriverScorePercentile: ReturnType<typeof createGetDriverScorePercentileUseCase>;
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
      '/drivers/:address/reputation/percentile',
      {
        schema: {
          params: driverAddressParamsSchema,
          response: { 200: getDriverScorePercentileResponseSchema },
        },
      },
      async (request, reply) => {
        const result = await useCases.getDriverScorePercentile({ address: request.params.address });
        void reply.status(200).send(ok(result));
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
