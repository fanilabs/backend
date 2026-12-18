import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok } from '../../../shared/http/index.js';
import type { Fleet, FleetDriver, FleetWithDrivers } from '../domain/index.js';
import type {
  createBuildFleetTransactionsUseCases,
  createGetFleetUseCase,
  createGetPayoutAddressUseCase,
  createGetFleetDriverTierMixUseCase,
  createGetFleetInvitationCohortsUseCase,
  createGetSharedFleetDriversUseCase,
  createListFleetsWithoutActiveDriversUseCase,
} from '../application/index.js';
import {
  acceptFleetInviteBodySchema,
  addDriverToFleetBodySchema,
  fleetIdParamsSchema,
  getFleetQuerySchema,
  fleetDriverTierMixResponseSchema,
  fleetInvitationCohortsResponseSchema,
  getFleetResponseSchema,
  listFleetsWithoutActiveDriversQuerySchema,
  listFleetsWithoutActiveDriversResponseSchema,
  payoutAddressParamsSchema,
  payoutAddressResponseSchema,
  registerFleetBodySchema,
  removeDriverFromFleetBodySchema,
  sharedFleetDriversParamsSchema,
  sharedFleetDriversResponseSchema,
  transactionResponseSchema,
  updateFleetTreasuryBodySchema,
} from './schemas.js';

export interface FleetUseCases {
  getFleet: ReturnType<typeof createGetFleetUseCase>;
  getPayoutAddress: ReturnType<typeof createGetPayoutAddressUseCase>;
  getSharedFleetDrivers: ReturnType<typeof createGetSharedFleetDriversUseCase>;
  getFleetInvitationCohorts: ReturnType<typeof createGetFleetInvitationCohortsUseCase>;
  getFleetDriverTierMix: ReturnType<typeof createGetFleetDriverTierMixUseCase>;
  listFleetsWithoutActiveDrivers: ReturnType<typeof createListFleetsWithoutActiveDriversUseCase>;
  buildTransactions: ReturnType<typeof createBuildFleetTransactionsUseCases>;
}

function serializeFleetDriver(driver: FleetDriver) {
  return {
    id: driver.id,
    driverAddress: driver.driverAddress,
    status: driver.status,
    invitedAt: driver.invitedAt.toISOString(),
    acceptedAt: driver.acceptedAt?.toISOString() ?? null,
    removedAt: driver.removedAt?.toISOString() ?? null,
  };
}

function serializeFleetSummary(fleet: Fleet) {
  return {
    id: fleet.id,
    chainFleetId: fleet.chainFleetId.toString(),
    ownerAddress: fleet.ownerAddress,
    treasuryAddress: fleet.treasuryAddress,
    createdAt: fleet.createdAt.toISOString(),
    updatedAt: fleet.updatedAt.toISOString(),
  };
}

function serializeFleet(fleet: FleetWithDrivers) {
  return {
    id: fleet.id,
    chainFleetId: fleet.chainFleetId.toString(),
    ownerAddress: fleet.ownerAddress,
    treasuryAddress: fleet.treasuryAddress,
    createdAt: fleet.createdAt.toISOString(),
    updatedAt: fleet.updatedAt.toISOString(),
    drivers: fleet.drivers.map(serializeFleetDriver),
    totalActiveDrivers: fleet.totalActiveDrivers,
  };
}

export function createFleetRoutes(useCases: FleetUseCases): FastifyPluginAsyncZod {
  return async function fleetRoutes(app) {
    app.get(
      '/fleets/:chainFleetId',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          params: fleetIdParamsSchema,
          querystring: getFleetQuerySchema,
          response: { 200: getFleetResponseSchema },
        },
      },
      async (request, reply) => {
        const fleet = await useCases.getFleet({
          chainFleetId: BigInt(request.params.chainFleetId),
          includeRemoved: request.query.includeRemoved,
          driverLimit: request.query.driverLimit,
        });
        void reply.status(200).send(ok(serializeFleet(fleet)));
      },
    );

    app.get(
      '/fleets/without-active-drivers',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Lists registered fleets with no active driver memberships, including fleets with only pending invitations. Newest first.',
          querystring: listFleetsWithoutActiveDriversQuerySchema,
          response: { 200: listFleetsWithoutActiveDriversResponseSchema },
        },
      },
      async (request, reply) => {
        const page = await useCases.listFleetsWithoutActiveDrivers({
          limit: request.query.limit,
          offset: request.query.offset,
        });
        void reply.status(200).send(
          ok(page.fleets.map(serializeFleetSummary), {
            limit: request.query.limit,
            offset: request.query.offset,
            totalCount: page.totalCount,
          }),
        );
      },
    );

    app.get(
      '/fleets/:chainFleetId/driver-tier-mix',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            "Counts the fleet's active drivers by reputation tier. Active drivers without a driver profile are reported separately as missingProfiles.",
          params: fleetIdParamsSchema,
          response: { 200: fleetDriverTierMixResponseSchema },
        },
      },
      async (request, reply) => {
        const result = await useCases.getFleetDriverTierMix({
          chainFleetId: BigInt(request.params.chainFleetId),
        });
        void reply.status(200).send(ok(result));
      },
    );

    app.get(
      '/fleets/:chainFleetId/invitation-cohorts',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Groups the fleet invitations by UTC invitation month, with the number of each cohort that was accepted. Later acceptances count toward the original invitation cohort.',
          params: fleetIdParamsSchema,
          response: { 200: fleetInvitationCohortsResponseSchema },
        },
      },
      async (request, reply) => {
        const result = await useCases.getFleetInvitationCohorts({
          chainFleetId: BigInt(request.params.chainFleetId),
        });
        void reply.status(200).send(ok(result));
      },
    );

    app.get(
      '/fleets/:chainFleetId/shared-drivers/:otherChainFleetId',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Returns the driver addresses with an active membership in both fleets. Pending invitations are not counted.',
          params: sharedFleetDriversParamsSchema,
          response: { 200: sharedFleetDriversResponseSchema },
        },
      },
      async (request, reply) => {
        const result = await useCases.getSharedFleetDrivers({
          chainFleetId: BigInt(request.params.chainFleetId),
          otherChainFleetId: BigInt(request.params.otherChainFleetId),
        });
        void reply.status(200).send(ok(result));
      },
    );

    app.get(
      '/fleets/:chainFleetId/payout-address/:driverAddress',
      {
        schema: {
          params: payoutAddressParamsSchema,
          response: { 200: payoutAddressResponseSchema },
        },
      },
      async (request, reply) => {
        const payoutAddress = await useCases.getPayoutAddress({
          chainFleetId: BigInt(request.params.chainFleetId),
          driverAddress: request.params.driverAddress,
        });
        void reply.status(200).send(ok({ payoutAddress }));
      },
    );

    app.post(
      '/transactions/build/register-fleet',
      {
        onRequest: [authenticate],
        schema: {
          security: [{ bearerAuth: [] }],
          body: registerFleetBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildRegisterFleetTransaction(
          request.body,
        );
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/update-fleet-treasury',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          body: updateFleetTreasuryBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildUpdateFleetTreasuryTransaction({
          ...request.body,
          chainFleetId: BigInt(request.body.chainFleetId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/add-driver-to-fleet',
      {
        onRequest: [authenticate],
        schema: {
          security: [{ bearerAuth: [] }],
          body: addDriverToFleetBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildAddDriverToFleetTransaction({
          ...request.body,
          chainFleetId: BigInt(request.body.chainFleetId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/accept-fleet-invite',
      {
        onRequest: [authenticate],
        schema: {
          security: [{ bearerAuth: [] }],
          body: acceptFleetInviteBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildAcceptFleetInviteTransaction({
          ...request.body,
          chainFleetId: BigInt(request.body.chainFleetId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/remove-driver-from-fleet',
      {
        onRequest: [authenticate],
        schema: {
          security: [{ bearerAuth: [] }],
          body: removeDriverFromFleetBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildRemoveDriverFromFleetTransaction({
          ...request.body,
          chainFleetId: BigInt(request.body.chainFleetId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );
  };
}
