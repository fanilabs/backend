import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok } from '../../../shared/http/index.js';
import type { Escrow } from '../domain/index.js';
import type {
  createBuildEscrowTransactionsUseCases,
  createGetEscrowUseCase,
  createComputeHoldingDurationUseCase,
  createListEscrowRefundsUseCase,
  createListUnfundedDeliveriesUseCase,
  createProduceFeeStatementUseCase,
} from '../application/index.js';
import {
  createEscrowBodySchema,
  escrowIdParamsSchema,
  feeStatementQuerySchema,
  decodeRefundJournalCursor,
  encodeRefundJournalCursor,
  holdingDurationResponseSchema,
  feeStatementQuerySchema,
  feeStatementResponseSchema,
  getEscrowResponseSchema,
  refundEscrowBodySchema,
  refundJournalQuerySchema,
  refundJournalResponseSchema,
  releaseEscrowBodySchema,
  transactionResponseSchema,
  unfundedDeliveriesQuerySchema,
  unfundedDeliveriesResponseSchema,
} from './schemas.js';

export interface EscrowUseCases {
  getEscrow: ReturnType<typeof createGetEscrowUseCase>;
  buildTransactions: ReturnType<typeof createBuildEscrowTransactionsUseCases>;
  produceFeeStatement: ReturnType<typeof createProduceFeeStatementUseCase>;
  listEscrowRefunds: ReturnType<typeof createListEscrowRefundsUseCase>;
  computeHoldingDuration: ReturnType<typeof createComputeHoldingDurationUseCase>;
  listUnfundedDeliveries: ReturnType<typeof createListUnfundedDeliveriesUseCase>;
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
      '/escrow/:chainDeliveryId',
      { schema: { params: escrowIdParamsSchema, response: { 200: getEscrowResponseSchema } } },
      async (request, reply) => {
        const escrow = await useCases.getEscrow({
          chainDeliveryId: BigInt(request.params.chainDeliveryId),
        });
        void reply.status(200).send(ok(serializeEscrow(escrow)));
      },
    );

    app.get(
      '/escrow/fee-statement',
      {
        onRequest: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          querystring: feeStatementQuerySchema,
          response: { 200: feeStatementResponseSchema },
        },
      },
      async (request, reply) => {
        const { releasedFrom, releasedBefore } = request.query;
        const rows = await useCases.produceFeeStatement({
          ...(releasedFrom !== undefined && { releasedFrom: new Date(releasedFrom) }),
          ...(releasedBefore !== undefined && { releasedBefore: new Date(releasedBefore) }),
        });
        void reply.status(200).send(
          ok(
            rows.map((row) => ({
              month: row.month,
              token: row.token,
              recordedFeeTotal: row.recordedFeeTotal.toString(),
              recordedFeeCount: row.recordedFeeCount,
              zeroFeeCount: row.zeroFeeCount,
              missingFeeCount: row.missingFeeCount,
            })),
          ),
        );
      },
    );

    app.get(
      '/escrow/refunds',
      {
        onRequest: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          querystring: refundJournalQuerySchema,
          response: { 200: refundJournalResponseSchema },
        },
      },
      async (request, reply) => {
        const { limit, cursor } = request.query;
        const page = await useCases.listEscrowRefunds({
          ...(limit !== undefined && { limit }),
          ...(cursor !== undefined && { after: decodeRefundJournalCursor(cursor) ?? undefined }),
        });
        const nextCursor = page.nextCursor ? encodeRefundJournalCursor(page.nextCursor) : null;
        void reply
          .status(200)
          .send(
            ok(
              page.items.map(serializeEscrow),
              { limit: page.limit, nextCursor },
            ),
          );
      },
    );

    app.get(
      '/escrow/holding-duration',
      {
        onRequest: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          response: { 200: holdingDurationResponseSchema },
        },
      },
      async (_request, reply) => {
        const stats = await useCases.computeHoldingDuration();
        void reply.status(200).send(ok(stats));
      },
    );

    app.get(
      '/escrow/unfunded-deliveries',
      {
        onRequest: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          querystring: unfundedDeliveriesQuerySchema,
          response: { 200: unfundedDeliveriesResponseSchema },
        },
      },
      async (request, reply) => {
        const { limit, after } = request.query;
        const page = await useCases.listUnfundedDeliveries({
          ...(limit !== undefined && { limit }),
          ...(after !== undefined && { after: BigInt(after) }),
        });
        void reply.status(200).send(
          ok(
            page.chainDeliveryIds.map((id) => id.toString()),
            {
              limit: page.limit,
              nextCursor: page.nextCursor === null ? null : page.nextCursor.toString(),
            },
          ),
        );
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
