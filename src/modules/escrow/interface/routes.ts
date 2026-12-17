import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok } from '../../../shared/http/index.js';
import type { Escrow } from '../domain/index.js';
import type {
  createBuildEscrowTransactionsUseCases,
  createGetEscrowUseCase,
  createProduceFeeStatementUseCase,
} from '../application/index.js';
import {
  createEscrowBodySchema,
  escrowIdParamsSchema,
  feeStatementQuerySchema,
  feeStatementResponseSchema,
  getEscrowResponseSchema,
  refundEscrowBodySchema,
  releaseEscrowBodySchema,
  transactionResponseSchema,
} from './schemas.js';

export interface EscrowUseCases {
  getEscrow: ReturnType<typeof createGetEscrowUseCase>;
  buildTransactions: ReturnType<typeof createBuildEscrowTransactionsUseCases>;
  produceFeeStatement: ReturnType<typeof createProduceFeeStatementUseCase>;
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
