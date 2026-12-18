import type { createListMissingSettlementTimestampsUseCase } from '../application/list-missing-settlement-timestamps.js';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireRole } from '../../../shared/http/index.js';
import type { Escrow } from '../domain/index.js';
import type {
  createBuildEscrowTransactionsUseCases,
  createCountEscrowsByAmountBandUseCase,
  createGetDailyNetFundingUseCase,
  createGetDisputedBalancesUseCase,
  createGetEscrowUseCase,
  createGetWalletStatementUseCase,
} from '../application/index.js';
import {
  amountBandCountsResponseSchema,
  amountBandsBodySchema,
  createEscrowBodySchema,
  disputedBalancesResponseSchema,
  escrowIdParamsSchema,
  feeStatementQuerySchema,
  decodeRefundJournalCursor,
  encodeRefundJournalCursor,
  holdingDurationResponseSchema,
  feeStatementQuerySchema,
  feeStatementResponseSchema,
  getEscrowResponseSchema,
  netFundingQuerySchema,
  netFundingResponseSchema,
  refundEscrowBodySchema,
  refundJournalQuerySchema,
  refundJournalResponseSchema,
  releaseEscrowBodySchema,
  transactionResponseSchema,
  reviewQuerySchema,
  missingSettlementTimestampsResponseSchema,
} from './schemas.js';
import { apiErrorResponseSchema } from '../../../shared/validation/api-error-response.js';

export interface EscrowUseCases {
  listMissingSettlementTimestamps: ReturnType<typeof createListMissingSettlementTimestampsUseCase>;
  getEscrow: ReturnType<typeof createGetEscrowUseCase>;
  getEscrowLiabilities: ReturnType<typeof createGetEscrowLiabilitiesUseCase>;
  buildTransactions: ReturnType<typeof createBuildEscrowTransactionsUseCases>;
  getDisputedBalances: ReturnType<typeof createGetDisputedBalancesUseCase>;
  getWalletStatement: ReturnType<typeof createGetWalletStatementUseCase>;
  countByAmountBand: ReturnType<typeof createCountEscrowsByAmountBandUseCase>;
  getDailyNetFunding: ReturnType<typeof createGetDailyNetFundingUseCase>;
}

/** Restricted operational reporting — gated to `ADMIN`, like analytics. */
const adminOnly = [authenticate, requireRole('ADMIN')];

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

    app.get(
      '/escrow/disputed-balances',
      {
        preHandler: adminOnly,
        schema: {
          security: [{ bearerAuth: [] }],
          description:
            'Requires ADMIN role. Currently disputed principal grouped by initiating wallet (`disputedBy`) and token. A `null` disputedBy groups disputes with no resolvable initiating wallet.',
          response: { 200: disputedBalancesResponseSchema },
        },
      },
      async (_request, reply) => {
        const rows = await useCases.getDisputedBalances();
        void reply.status(200).send(
          ok(
            rows.map((row) => ({
              disputedBy: row.disputedBy,
              token: row.token,
              disputedAmount: row.disputedAmount.toString(),
              disputedCount: row.disputedCount,
            })),
          ),
        );
      },
    );

    app.get(
      '/escrow/wallets/:address/statement',
      {
        schema: {
          params: walletParamsSchema,
          response: { 200: walletStatementResponseSchema },
        },
      },
      async (request, reply) => {
        const rows = await useCases.getWalletStatement(request.params.address);
        void reply.status(200).send(
          ok(
            rows.map((row) => ({
              chainDeliveryId: row.chainDeliveryId.toString(),
              token: row.token,
              amount: row.amount.toString(),
              status: row.status,
              createdAtChain: row.createdAtChain.toISOString(),
              roles: row.roles,
            })),
          ),
        );
      },
    );

    app.post(
      '/escrow/amount-bands',
      {
        schema: {
          body: amountBandsBodySchema,
          response: { 200: amountBandCountsResponseSchema },
        },
      },
      async (request, reply) => {
        const rows = await useCases.countByAmountBand({
          token: request.body.token,
          bands: request.body.bands.map((band) => ({
            lower: BigInt(band.lower),
            upper: band.upper === undefined || band.upper === null ? null : BigInt(band.upper),
          })),
        });
        void reply.status(200).send(
          ok(
            rows.map((row) => ({
              lower: row.lower.toString(),
              upper: row.upper === null ? null : row.upper.toString(),
              count: row.count,
            })),
          ),
        );
      },
    );

    app.get(
      '/escrow/net-funding',
      {
        schema: {
          querystring: netFundingQuerySchema,
          response: { 200: netFundingResponseSchema },
        },
      },
      async (request, reply) => {
        const rows = await useCases.getDailyNetFunding(request.query);
        void reply.status(200).send(
          ok(
            rows.map((row) => ({
              date: row.date,
              token: row.token,
              enteredAmount: row.enteredAmount.toString(),
              exitedAmount: row.exitedAmount.toString(),
              netAmount: row.netAmount.toString(),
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
