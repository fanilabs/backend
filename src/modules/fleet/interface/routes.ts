import { jsonSchemaTransform, type FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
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
import type { createListFleetsByTreasuryUseCase } from '../application/list-fleets-by-treasury.js';
import type { createGetInvitationLatencyUseCase } from '../application/get-invitation-latency.js';
import type { createExportMembershipRosterUseCase } from '../application/export-membership-roster.js';
import type { createListMyFleetsUseCase } from '../application/list-my-fleets.js';
import {
  acceptFleetInviteBodySchema,
  addDriverToFleetBodySchema,
  fleetIdParamsSchema,
  fleetLookupResponseSchema,
  fleetNotFoundSchema,
  indexedFleetIdParamsSchema,
  invitationLatencyResponseSchema,
  membershipRosterResponseSchema,
  fleetUnauthorizedSchema,
  fleetValidationErrorSchema,
  ownerFleetQuerySchema,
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
  treasuryFleetQuerySchema,
  transactionResponseSchema,
  updateFleetTreasuryBodySchema,
} from './schemas.js';

export interface FleetUseCases {
  listFleetsByTreasury: ReturnType<typeof createListFleetsByTreasuryUseCase>;
  getInvitationLatency: ReturnType<typeof createGetInvitationLatencyUseCase>;
  exportMembershipRoster: ReturnType<typeof createExportMembershipRosterUseCase>;
  listMyFleets: ReturnType<typeof createListMyFleetsUseCase>;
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
    ...serializeFleetSummary(fleet),
    drivers: fleet.drivers.map(serializeFleetDriver),
    totalActiveDrivers: fleet.totalActiveDrivers,
  };
}

export function createFleetRoutes(useCases: FleetUseCases): FastifyPluginAsyncZod {
  return async function fleetRoutes(app) {
    app.get(
      '/fleets',
      {
        preHandler: authenticate,
        schema: {
          description: 'List indexed fleets for an exact owner wallet, newest first.',
          security: [{ bearerAuth: [] }],
          querystring: ownerFleetQuerySchema,
          response: {
            200: fleetLookupResponseSchema,
            400: fleetValidationErrorSchema,
            401: fleetUnauthorizedSchema,
          },
        },
      },
      async (request, reply) => {
        const { ownerAddress, page, limit } = request.query;
        const fleets = await useCases.listMyFleets(ownerAddress, { page, limit });
        return reply.send(ok(fleets.map(serializeFleetSummary), { page, limit }));
      },
    );

    app.get(
      '/fleets/by-treasury',
      {
        preHandler: authenticate,
        schema: {
          description: 'List indexed fleets for an exact treasury wallet, newest first.',
          security: [{ bearerAuth: [] }],
          querystring: treasuryFleetQuerySchema,
          response: {
            200: fleetLookupResponseSchema,
            400: fleetValidationErrorSchema,
            401: fleetUnauthorizedSchema,
          },
        },
      },
      async (request, reply) => {
        const { treasuryAddress, page, limit } = request.query;
        const fleets = await useCases.listFleetsByTreasury(treasuryAddress, { page, limit });
        return reply.send(ok(fleets.map(serializeFleetSummary), { page, limit }));
      },
    );

    app.get(
      '/fleets/:chainFleetId/invitation-latency',
      {
        preHandler: authenticate,
        schema: {
          description: 'Summarize recorded invitation acceptance times in milliseconds.',
          security: [{ bearerAuth: [] }],
          params: indexedFleetIdParamsSchema,
          response: {
            200: invitationLatencyResponseSchema,
            400: fleetValidationErrorSchema,
            401: fleetUnauthorizedSchema,
            404: fleetNotFoundSchema,
          },
        },
      },
      async (request, reply) => {
        const latency = await useCases.getInvitationLatency(BigInt(request.params.chainFleetId));
        return reply.send(ok(latency));
      },
    );

    app.get(
      '/fleets/:chainFleetId/roster.csv',
      {
        preHandler: authenticate,
        config: {
          swaggerTransform: (input) => {
            const { schema, url } = jsonSchemaTransform(input);
            const response = schema.response as Record<number, unknown>;
            return {
              url,
              schema: {
                ...schema,
                response: {
                  ...response,
                  200: {
                    description: 'Fleet membership roster',
                    content: { 'text/csv': { schema: response[200] } },
                  },
                },
              },
            };
          },
        },
        schema: {
          description: 'Download the recorded fleet membership roster as CSV.',
          security: [{ bearerAuth: [] }],
          params: indexedFleetIdParamsSchema,
          response: {
            200: membershipRosterResponseSchema,
            400: fleetValidationErrorSchema,
            401: fleetUnauthorizedSchema,
            404: fleetNotFoundSchema,
          },
        },
      },
      async (request, reply) => {
        const chainFleetId = BigInt(request.params.chainFleetId);
        const csv = await useCases.exportMembershipRoster(chainFleetId);
        return reply
          .type('text/csv; charset=utf-8')
          .header('Content-Disposition', `attachment; filename="fleet-${chainFleetId}-roster.csv"`)
          .send(csv);
      },
    );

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
