import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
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

