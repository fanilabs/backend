import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok } from '../../../shared/http/index.js';
import {
  groupDeliveriesByOrigin,
  listRecordedMilestones,
  serializeDelivery,
} from '../domain/index.js';
import type {
  createBuildDeliveryTransactionsUseCases,
  createGetDeliveryUseCase,
  createListDeliveriesUseCase,
} from '../application/index.js';
import {
  assignDriverBodySchema,
  cancelDeliveryBodySchema,
  confirmDeliveryBodySchema,
  cargoRequirementsQuerySchema,
  createDeliveryBodySchema,
  deliveryIdParamsSchema,
  deliveryMilestonesResponseSchema,
  getDeliveryResponseSchema,
  listDeliveriesQuerySchema,
  listDeliveriesResponseSchema,
  markInTransitBodySchema,
  raiseDisputeBodySchema,
  transactionResponseSchema,
  unassignedByOriginResponseSchema,
} from './schemas.js';

export interface DeliveriesUseCases {
  listDeliveries: ReturnType<typeof createListDeliveriesUseCase>;
  getDelivery: ReturnType<typeof createGetDeliveryUseCase>;
  buildTransactions: ReturnType<typeof createBuildDeliveryTransactionsUseCases>;
}

export function createDeliveriesRoutes(useCases: DeliveriesUseCases): FastifyPluginAsyncZod {
  return async function deliveriesRoutes(app) {
    app.get(
      '/deliveries',
      {
        preHandler: authenticate,
        schema: {
          querystring: listDeliveriesQuerySchema,
          response: { 200: listDeliveriesResponseSchema },
        },
      },
      async (request, reply) => {
        const { senderAddress, recipientAddress, driverAddress, status, createdAfter, createdBefore } =
          request.query;
        const deliveries = await useCases.listDeliveries({
          ...(senderAddress && { senderAddress }),
          ...(recipientAddress && { recipientAddress }),
          ...(driverAddress && { driverAddress }),
          ...(status && { status }),
          ...(createdAfter && { createdAfter: new Date(createdAfter) }),
          ...(createdBefore && { createdBefore: new Date(createdBefore) }),
        });
        void reply.status(200).send(ok(deliveries.map(serializeDelivery)));
      },
    );

    app.get(
      '/deliveries/search/cargo-requirements',
      {
        preHandler: authenticate,
        schema: {
          querystring: cargoRequirementsQuerySchema,
          response: { 200: listDeliveriesResponseSchema },
        },
      },
      async (request, reply) => {
        const { cargoCategory, fragile, maxWeightGrams } = request.query;
        // Only unassigned (PENDING) shipments are candidates for new capacity.
        const deliveries = await useCases.listDeliveries({
          status: 'PENDING',
          ...(cargoCategory && { cargoCategory }),
          ...(fragile !== undefined && { fragile }),
          ...(maxWeightGrams !== undefined && { maxWeightGrams }),
        });
        void reply.status(200).send(ok(deliveries.map(serializeDelivery)));
      },
    );

    app.get(
      '/deliveries/dispatch/unassigned',
      {
        preHandler: authenticate,
        schema: { response: { 200: unassignedByOriginResponseSchema } },
      },
      async (_request, reply) => {
        // Pending shipments with no driver. Assigning a driver removes them.
        const deliveries = await useCases.listDeliveries({ status: 'PENDING', unassigned: true });
        const groups = groupDeliveriesByOrigin(deliveries).map(({ origin, deliveries: grouped }) => ({
          origin,
          deliveries: grouped.map(serializeDelivery),
        }));
        void reply.status(200).send(ok(groups));
      },
    );

    app.get(
      '/deliveries/:chainDeliveryId',
      {
        preHandler: authenticate,
        schema: { params: deliveryIdParamsSchema, response: { 200: getDeliveryResponseSchema } },
      },
      async (request, reply) => {
        const delivery = await useCases.getDelivery({
          chainDeliveryId: BigInt(request.params.chainDeliveryId),
        });
        void reply.status(200).send(ok(serializeDelivery(delivery)));
      },
    );

    app.get(
      '/deliveries/:chainDeliveryId/milestones',
      {
        preHandler: authenticate,
        schema: {
          params: deliveryIdParamsSchema,
          response: { 200: deliveryMilestonesResponseSchema },
        },
      },
      async (request, reply) => {
        const delivery = await useCases.getDelivery({
          chainDeliveryId: BigInt(request.params.chainDeliveryId),
        });
        const milestones = listRecordedMilestones(delivery).map(({ milestone, occurredAt }) => ({
          milestone,
          occurredAt: occurredAt.toISOString(),
        }));
        void reply
          .status(200)
          .send(ok({ chainDeliveryId: delivery.chainDeliveryId.toString(), milestones }));
      },
    );

    app.post(
      '/transactions/build/create-delivery',
      {
        preHandler: authenticate,
        schema: { body: createDeliveryBodySchema, response: { 200: transactionResponseSchema } },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildCreateDeliveryTransaction({
          ...request.body,
          estimatedDelivery: new Date(request.body.estimatedDelivery),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/assign-driver',
      {
        preHandler: authenticate,
        schema: { body: assignDriverBodySchema, response: { 200: transactionResponseSchema } },
      },
      async (request, reply) => {
        await ensureCallerOwnedByUser(config, request);
        const xdrEnvelope = await useCases.buildTransactions.buildAssignDriverTransaction({
          ...request.body,
          chainDeliveryId: BigInt(request.body.chainDeliveryId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/mark-in-transit',
      {
        preHandler: authenticate,
        schema: { body: markInTransitBodySchema, response: { 200: transactionResponseSchema } },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildMarkInTransitTransaction({
          ...request.body,
          chainDeliveryId: BigInt(request.body.chainDeliveryId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/confirm-delivery',
      {
        onRequest: [authenticate],
        schema: { body: confirmDeliveryBodySchema, response: { 200: transactionResponseSchema } },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildConfirmDeliveryTransaction({
          ...request.body,
          chainDeliveryId: BigInt(request.body.chainDeliveryId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/cancel-delivery',
      {
        preHandler: authenticate,
        schema: { body: cancelDeliveryBodySchema, response: { 200: transactionResponseSchema } },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildCancelDeliveryTransaction({
          ...request.body,
          chainDeliveryId: BigInt(request.body.chainDeliveryId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    // Deliberately `raise-delivery-dispute`, not `raise-dispute`: this builds
    // an invocation of `delivery_contract.raise_dispute` (Layer A — pauses
    // the delivery/escrow, cross-calling `escrow_contract.raise_dispute`;
    // PHASE_1_DOMAIN_ANALYSIS.md §10's call graph), a genuinely different
    // on-chain action from the `disputes` module's own
    // `POST /transactions/build/raise-dispute`, which invokes
    // `dispute_resolution_contract.raise_dispute` (Layer B — creates the
    // richer arbitration `DisputeCase` with evidence support, and itself
    // cross-calls this same `delivery_contract.raise_dispute` when
    // applicable). The two routes collided under the identical path before
    // this rename (`FST_ERR_DUPLICATED_ROUTE`, crashing `buildApp()`) — see
    // `tests/e2e/app.e2e.spec.ts`'s regression test. `disputes` keeps the
    // shorter, canonical path since it owns the complete dispute lifecycle
    // (raise → evidence → resolve) as one cohesive, already-tested REST
    // surface; this endpoint's request/response shape and behavior are
    // otherwise completely unchanged.
    app.post(
      '/transactions/build/raise-delivery-dispute',
      {
        preHandler: authenticate,
        schema: { body: raiseDisputeBodySchema, response: { 200: transactionResponseSchema } },
      },
      async (request, reply) => {
        await ensureCallerOwnedByUser(config, request);
        const xdrEnvelope = await useCases.buildTransactions.buildRaiseDisputeTransaction({
          ...request.body,
          chainDeliveryId: BigInt(request.body.chainDeliveryId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );
  };
}
