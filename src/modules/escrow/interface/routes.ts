import type { createListMissingSettlementTimestampsUseCase } from '../application/list-missing-settlement-timestamps.js';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireRole } from '../../../shared/http/index.js';
import type { Escrow } from '../domain/index.js';
import type {
  createBuildEscrowTransactionsUseCases,
  createGetEscrowUseCase,
} from '../application/index.js';
import {
  createEscrowBodySchema,
  escrowIdParamsSchema,
  getEscrowResponseSchema,
  refundEscrowBodySchema,
  releaseEscrowBodySchema,
  transactionResponseSchema,
  reviewQuerySchema,
  missingSettlementTimestampsResponseSchema,
} from './schemas.js';
import { apiErrorResponseSchema } from '../../../shared/validation/api-error-response.js';

export interface EscrowUseCases {
  listMissingSettlementTimestamps: ReturnType<typeof createListMissingSettlementTimestampsUseCase>;
  getEscrow: ReturnType<typeof createGetEscrowUseCase>;
  buildTransactions: ReturnType<typeof createBuildEscrowTransactionsUseCases>;
}

function serializeEscrow(escrow: Escrow) {
  return {
    id: escrow.id,
    chainDeliveryId: escrow.chainDeliveryId.toString(),
    senderAddress: escrow.senderAddress,
    recipientAddress: escrow.recipientAddress,
    driverAddress: escrow.driverAddress,
    token: escrow.token,
    amount: escrow.amount.toString(),
    platformFee: escrow.platformFee?.toString() ?? null,
    status: escrow.status,
    disputedBy: escrow.disputedBy,
    disputedAt: escrow.disputedAt?.toISOString() ?? null,
    releasedAt: escrow.releasedAt?.toISOString() ?? null,
    refundedAt: escrow.refundedAt?.toISOString() ?? null,
    createdAtChain: escrow.createdAtChain.toISOString(),
  };
}

export function createEscrowRoutes(useCases: EscrowUseCases): FastifyPluginAsyncZod {
  return async function escrowRoutes(app) {
    app.get(
      '/escrow/missing-settlement-timestamps',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          description: 'Lists settled escrows missing the timestamp for their settlement status. No query parameters.',
          security: [{ bearerAuth: [] }],
          querystring: reviewQuerySchema,
          response: { 200: missingSettlementTimestampsResponseSchema, 400: apiErrorResponseSchema, 401: apiErrorResponseSchema, 403: apiErrorResponseSchema },
        },
      },
      async (_request, reply) => {
        void reply.status(200).send(ok(await useCases.listMissingSettlementTimestamps()));
      },
    );

    app.get(
      '/escrow/:chainDeliveryId',
      { schema: { params: escrowIdParamsSchema, response: { 200: getEscrowResponseSchema } } },
      async (request, reply) => {
        const escrow = await useCases.getEscrow({
          chainDeliveryId: BigInt(request.params.chainDeliveryId),
        });
        void reply.status(200).send(ok(serializeEscrow(escrow)));
      },
    );

    app.post(
      '/transactions/build/create-escrow',
      {
        onRequest: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          body: createEscrowBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildCreateEscrowTransaction({
          ...request.body,
          chainDeliveryId: BigInt(request.body.chainDeliveryId),
          amount: BigInt(request.body.amount),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/release-escrow',
      {
        onRequest: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          body: releaseEscrowBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildReleaseEscrowTransaction({
          ...request.body,
          chainDeliveryId: BigInt(request.body.chainDeliveryId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/refund-escrow',
      {
        onRequest: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          body: refundEscrowBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildRefundEscrowTransaction({
          ...request.body,
          chainDeliveryId: BigInt(request.body.chainDeliveryId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );
  };
}

export function createSettlementReviewRoutes(
  listMissingSettlementTimestamps: ReturnType<typeof createListMissingSettlementTimestamps>,
): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/escrow/missing-settlement-timestamps', {
      onRequest: [authenticate, requireRole('ADMIN')],
      schema: {
        security: [{ bearerAuth: [] }],
        querystring: settlementReviewQuerySchema,
        response: { 200: settlementReviewResponseSchema, ...reviewerReportErrors },
      },
    }, async (request, reply) => {
      void reply.send(ok(await listMissingSettlementTimestamps(request.query)));
    });
  };
}
