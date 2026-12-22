import type { createGetResolutionTimesUseCase } from '../application/get-resolution-times.js';
import type { createListDisputesAwaitingEvidenceUseCase } from '../application/list-disputes-awaiting-evidence.js';
import type { createGetDisputeJournalUseCase } from '../application/get-dispute-journal.js';
import type { createGetEvidenceConfirmationReconciliationUseCase } from '../application/get-evidence-confirmation-reconciliation.js';
import type { createGetEvidenceContentTypeSummaryUseCase } from '../application/get-evidence-content-type-summary.js';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, ok, requireRole, requireUser } from '../../../shared/http/index.js';
import type {
  CaseJournalEvent,
  EvidenceWithVerification,
  GetCaseJournalResult,
  GetDisputeResult,
  FindReusedEvidenceHashResult,
  GetEvidenceManifestResult,
  GetResolverOutcomesResult,
} from '../application/index.js';
import type {
  createAssignEvidenceExhibitUseCase,
  createBuildDisputeTransactionsUseCases,
  createDownloadEvidenceUseCase,
  createGetCaseJournalUseCase,
  createGetDisputeUseCase,
  createGetEvidenceAccessAuditUseCase,
  createGetFirstEvidenceDelayUseCase,
  createFindReusedEvidenceHashUseCase,
  createGetEvidenceManifestUseCase,
  createGetResolverOutcomesUseCase,
  createListCaseExhibitsUseCase,
  createUploadEvidenceUseCase,
} from '../application/index.js';
import {
  addEvidenceHashBodySchema,
  assignEvidenceExhibitBodySchema,
  assignEvidenceExhibitResponseSchema,
  createUploadEvidenceBodySchema,
  disputeIdParamsSchema,
  disputeJournalParamsSchema,
  disputeJournalResponseSchema,
  evidenceAccessAuditResponseSchema,
  evidenceHashParamsSchema,
  evidenceIdParamsSchema,
  firstEvidenceDelayResponseSchema,
  getCaseJournalResponseSchema,
  evidenceManifestResponseSchema,
  evidenceConfirmationReconciliationResponseSchema,
  evidenceContentTypeSummaryResponseSchema,
  getDisputeResponseSchema,
  listCaseExhibitsResponseSchema,
  resolverOutcomesResponseSchema,
  reusedEvidenceHashResponseSchema,
  raiseDisputeBodySchema,
  resolveDisputeBodySchema,
  resolveDisputeSplitFundsBodySchema,
  transactionResponseSchema,
  uploadEvidenceResponseSchema,
  reviewQuerySchema,
  resolutionTimesResponseSchema,
  evidenceQueueResponseSchema,
} from './schemas.js';
import { apiErrorResponseSchema } from '../../../shared/validation/api-error-response.js';

export interface DisputeUseCases {
  getDisputeJournal: ReturnType<typeof createGetDisputeJournalUseCase>;
  listDisputesAwaitingEvidence: ReturnType<typeof createListDisputesAwaitingEvidenceUseCase>;
  getResolutionTimes: ReturnType<typeof createGetResolutionTimesUseCase>;
  getFirstEvidenceDelay: ReturnType<typeof createGetFirstEvidenceDelayUseCase>;
  getDispute: ReturnType<typeof createGetDisputeUseCase>;
  getCaseJournal: ReturnType<typeof createGetCaseJournalUseCase>;
  getResolverOutcomes: ReturnType<typeof createGetResolverOutcomesUseCase>;
  getEvidenceManifest: ReturnType<typeof createGetEvidenceManifestUseCase>;
  getEvidenceAccessAudit: ReturnType<typeof createGetEvidenceAccessAuditUseCase>;
  assignEvidenceExhibit: ReturnType<typeof createAssignEvidenceExhibitUseCase>;
  listCaseExhibits: ReturnType<typeof createListCaseExhibitsUseCase>;
  findReusedEvidenceHash: ReturnType<typeof createFindReusedEvidenceHashUseCase>;
  getEvidenceConfirmationReconciliation: ReturnType<typeof createGetEvidenceConfirmationReconciliationUseCase>;
  getEvidenceContentTypeSummary: ReturnType<typeof createGetEvidenceContentTypeSummaryUseCase>;
  uploadEvidence: ReturnType<typeof createUploadEvidenceUseCase>;
  downloadEvidence: ReturnType<typeof createDownloadEvidenceUseCase>;
  markEvidenceReviewed: ReturnType<typeof createMarkEvidenceReviewedUseCase>;
  buildTransactions: ReturnType<typeof createBuildDisputeTransactionsUseCases>;
}

export interface DisputeRoutesConfig {
  evidenceMaxBytes: number;
}

/** Maps a (safe) content type to the file extension appended to the evidence
 * download filename so desktop OS viewers can open the file directly (#390).
 * Unrecognized types fall back to `.bin`. */
const CONTENT_TYPE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'audio/mpeg': '.mp3',
  'video/mp4': '.mp4',
};

function extensionForContentType(contentType: string): string {
  return CONTENT_TYPE_EXTENSIONS[contentType] ?? '.bin';
}

/** `toISOString()` throws `RangeError` on an invalid `Date`, so a single corrupt
 * nullable `resolvedAt` would otherwise turn the whole `getDispute` response
 * into a 500 (#293). An invalid date serializes to `null` (the schema's own
 * nullable value) instead of taking the endpoint down. */
function toIsoStringOrNull(date: Date | null | undefined): string | null {
  if (!date) return null;
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function serializeEvidence(evidence: EvidenceWithVerification) {
  const createdAt = evidence.createdAt.toISOString();
  return {
    id: evidence.id,
    hash: evidence.hash,
    contentType: evidence.contentType,
    caption: evidence.caption ?? null,
    uploadedBy: evidence.uploadedBy,
    createdAt,
    collectedAt: evidence.collectedAt ? evidence.collectedAt.toISOString() : null,
    submittedAt: createdAt,
    confirmedOnChain: evidence.confirmedOnChain,
  };
}

function serializeCaseJournalEvent(event: CaseJournalEvent) {
  const base = { type: event.type, occurredAt: event.occurredAt.toISOString() };
  switch (event.type) {
    case 'EVIDENCE_SUBMITTED':
      return { ...base, evidenceId: event.evidenceId, hash: event.hash };
    case 'DISPUTE_RESOLVED':
      return { ...base, status: event.status };
    default:
      return base;
  }
}

function serializeReusedEvidenceHash(result: FindReusedEvidenceHashResult) {
  return {
    hash: result.hash,
    caseCount: result.caseCount,
    cases: result.cases.map((item) => ({
      disputeId: item.disputeId,
      chainDeliveryId: item.chainDeliveryId.toString(),
      status: item.status,
    })),
  };
}

function serializeEvidenceManifest(result: GetEvidenceManifestResult) {
  return {
    disputeId: result.disputeId,
    chainDeliveryId: result.chainDeliveryId.toString(),
    items: result.items.map((item) => {
      const createdAt = item.createdAt.toISOString();
      return {
        evidenceId: item.evidenceId,
        hash: item.hash,
        mediaType: item.mediaType,
        createdAt,
        collectedAt: item.collectedAt ? item.collectedAt.toISOString() : null,
        submittedAt: createdAt,
      };
    }),
  };
}

function serializeResolverOutcomes(result: GetResolverOutcomesResult) {
  return {
    resolvers: result.resolvers.map((resolver) => ({
      resolverId: resolver.resolverId,
      resolutionCount: resolver.resolutionCount,
      shareObservationCount: resolver.shareObservationCount,
      missingShareObservationCount: resolver.missingShareObservationCount,
      averageSenderShareBps: resolver.averageSenderShareBps,
    })),
  };
}

function serializeCaseJournal(result: GetCaseJournalResult) {
  return {
    disputeId: result.disputeId,
    chainDeliveryId: result.chainDeliveryId.toString(),
    events: result.events.map(serializeCaseJournalEvent),
  };
}

function serializeDispute(result: GetDisputeResult) {
  return {
    id: result.dispute.id,
    chainDeliveryId: result.dispute.chainDeliveryId.toString(),
    status: result.dispute.status,
    raisedBy: result.dispute.raisedBy,
    raisedAt: result.dispute.raisedAt.toISOString(),
    resolvedBy: result.dispute.resolvedBy,
    resolvedAt: toIsoStringOrNull(result.dispute.resolvedAt),
    senderShareBps: result.dispute.senderShareBps,
    evidence: result.evidence.map(serializeEvidence),
  };
}

/** Upper bound for the raw JSON request body of the evidence upload route.
 * Base64 inflates the binary payload by ~4/3, so the transport limit must sit
 * above `evidenceMaxBytes` to leave room for the JSON envelope (contentType,
 * uploadedBy, etc.). Fastify rejects larger bodies with HTTP 413 before the
 * full JSON string is buffered into the V8 heap (#393). */
const EVIDENCE_UPLOAD_BODY_LIMIT = 15 * 1024 * 1024;

export function createDisputeRoutes(
  useCases: DisputeUseCases,
  config: DisputeRoutesConfig,
): FastifyPluginAsyncZod {
  const uploadEvidenceBodySchemaWithLimit = createUploadEvidenceBodySchema(config.evidenceMaxBytes);
  return async function disputeRoutes(app) {
    app.get(
      '/disputes/awaiting-evidence',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          description:
            'Lists open disputes without stored evidence, oldest first. No query parameters.',
          security: [{ bearerAuth: [] }],
          querystring: reviewQuerySchema,
          response: {
            200: evidenceQueueResponseSchema,
            400: apiErrorResponseSchema,
            401: apiErrorResponseSchema,
            403: apiErrorResponseSchema,
          },
        },
      },
      async (_request, reply) => {
        void reply.status(200).send(ok(await useCases.listDisputesAwaitingEvidence()));
      },
    );

    app.get(
      '/disputes/resolution-times',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          description:
            'Summarizes elapsed resolution time by UTC opening month. No query parameters.',
          security: [{ bearerAuth: [] }],
          querystring: reviewQuerySchema,
          response: {
            200: resolutionTimesResponseSchema,
            400: apiErrorResponseSchema,
            401: apiErrorResponseSchema,
            403: apiErrorResponseSchema,
          },
        },
      },
      async (_request, reply) => {
        void reply.status(200).send(ok(await useCases.getResolutionTimes()));
      },
    );

    app.get(
      '/disputes/first-evidence-delay',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          description:
            'Requires ADMIN role. Reports delay from dispute opening to earliest evidence creation grouped by UTC opening week, with cases lacking evidence reported separately.',
          security: [{ bearerAuth: [] }],
          querystring: reviewQuerySchema,
          response: {
            200: firstEvidenceDelayResponseSchema,
            400: apiErrorResponseSchema,
            401: apiErrorResponseSchema,
            403: apiErrorResponseSchema,
          },
        },
      },
      async (_request, reply) => {
        void reply.status(200).send(ok(await useCases.getFirstEvidenceDelay()));
      },
    );

    app.get(
      '/disputes/:chainDeliveryId/journal',
      {
        schema: {
          description:
            'Returns opening, stored evidence submissions, and recorded resolution in chronological order.',
          params: disputeJournalParamsSchema,
          querystring: reviewQuerySchema,
          response: {
            200: disputeJournalResponseSchema,
            400: apiErrorResponseSchema,
            404: apiErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const journal = await useCases.getDisputeJournal(BigInt(request.params.chainDeliveryId));
        void reply.status(200).send(ok(journal));
      },
    );

    app.get(
      '/disputes/:chainDeliveryId',
      { schema: { params: disputeIdParamsSchema, querystring: evidenceOrderQuerySchema, response: { 200: getDisputeResponseSchema } } },
      async (request, reply) => {
        const result = await useCases.getDispute({
          chainDeliveryId: request.params.chainDeliveryId,
          order: request.query.order,
        });
        void reply.status(200).send(ok(serializeDispute(result)));
      },
    );

    app.get(
      '/disputes/resolver-outcomes',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description: 'Requires ADMIN role.',
          response: { 200: resolverOutcomesResponseSchema },
        },
      },
      async (_request, reply) => {
        const result = await useCases.getResolverOutcomes();
        void reply.status(200).send(ok(serializeResolverOutcomes(result)));
      },
    );

    app.get(
      '/disputes/:chainDeliveryId/evidence-manifest',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          params: disputeIdParamsSchema,
          querystring: evidenceOrderQuerySchema,
          response: { 200: evidenceManifestResponseSchema },
        },
      },
      async (request, reply) => {
        const user = requireUser(request);
        const result = await useCases.getEvidenceManifest({
          chainDeliveryId: request.params.chainDeliveryId,
          requesterId: user.id,
          requesterRole: user.role,
          order: request.query.order,
        });
        void reply.status(200).send(ok(serializeEvidenceManifest(result)));
      },
    );

    app.get(
      '/disputes/evidence-hashes/:evidenceHash/cases',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          security: [{ bearerAuth: [] }],
          description: 'Requires ADMIN role.',
          params: evidenceHashParamsSchema,
          response: { 200: reusedEvidenceHashResponseSchema },
        },
      },
      async (request, reply) => {
        const result = await useCases.findReusedEvidenceHash({
          hash: request.params.evidenceHash,
        });
        void reply.status(200).send(ok(serializeReusedEvidenceHash(result)));
      },
    );

    app.post(
      '/disputes/:chainDeliveryId/evidence',
      {
        preHandler: authenticate,
        bodyLimit: Math.max(EVIDENCE_UPLOAD_BODY_LIMIT, config.evidenceMaxBytes),
        schema: {
          security: [{ bearerAuth: [] }],
          params: disputeIdParamsSchema,
          body: uploadEvidenceBodySchemaWithLimit,
          response: { 200: uploadEvidenceResponseSchema },
        },
      },
      async (request, reply) => {
        const { evidence } = await useCases.uploadEvidence({
          chainDeliveryId: request.params.chainDeliveryId,
          contentType: request.body.contentType,
          uploadedBy: request.body.uploadedBy,
          bytes: Buffer.from(request.body.base64Content, 'base64'),
          requesterId: requireUser(request).id,
          collectedAt: request.body.collectedAt ? new Date(request.body.collectedAt) : null,
        });
        const createdAt = evidence.createdAt.toISOString();
        void reply.status(200).send(ok({
          evidenceId: evidence.id,
          hash: evidence.hash,
          createdAt,
          collectedAt: evidence.collectedAt ? evidence.collectedAt.toISOString() : null,
          submittedAt: createdAt,
        }));
      },
    );

    app.post(
      '/disputes/:chainDeliveryId/evidence/:evidenceId/reviewed',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          params: markEvidenceReviewedParamsSchema,
          response: { 200: markEvidenceReviewedResponseSchema },
        },
      },
      async (request, reply) => {
        const user = requireUser(request);
        const result = await useCases.markEvidenceReviewed({
          chainDeliveryId: request.params.chainDeliveryId,
          evidenceId: request.params.evidenceId,
          reviewerId: user.id,
        });
        void reply.status(200).send(ok({
          evidenceId: result.evidence.id,
          reviewedAt: result.evidence.reviewedAt!.toISOString(),
        }));
      },
    );

    app.get(
      '/disputes/evidence/:evidenceId/download',
      {
        preHandler: authenticate,
        schema: {
          description:
            'Downloads an evidence file for an authorized participant or ADMIN, appending a restricted audit event on success.',
          security: [{ bearerAuth: [] }],
          params: evidenceIdParamsSchema,
          response: {
            400: apiErrorResponseSchema,
            401: apiErrorResponseSchema,
            403: apiErrorResponseSchema,
            404: apiErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const user = requireUser(request);
        const { contentType, bytes } = await useCases.downloadEvidence({
          evidenceId: request.params.evidenceId,
          requesterId: user.id,
          requesterRole: user.role,
        });
        const allowedTypes = [
          'image/jpeg',
          'image/png',
          'image/webp',
          'application/pdf',
          'audio/mpeg',
          'video/mp4',
        ];
        const safeContentType = allowedTypes.includes(contentType)
          ? contentType
          : 'application/octet-stream';
        const extension = extensionForContentType(safeContentType);
        void reply
          .status(200)
          .type(safeContentType)
          .header(
            'Content-Disposition',
            `attachment; filename="${request.params.evidenceId}${extension}"`,
          )
          .send(bytes);
      },
    );

    app.get(
      '/disputes/evidence/:evidenceId/access-audit',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          description:
            'Requires ADMIN role. Lists restricted audit events recorded for successful authenticated downloads of an evidence item.',
          security: [{ bearerAuth: [] }],
          params: evidenceIdParamsSchema,
          response: {
            200: evidenceAccessAuditResponseSchema,
            400: apiErrorResponseSchema,
            401: apiErrorResponseSchema,
            403: apiErrorResponseSchema,
            404: apiErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const result = await useCases.getEvidenceAccessAudit({
          evidenceId: request.params.evidenceId,
        });
        void reply.status(200).send(
          ok({
            evidenceId: result.evidenceId,
            accesses: result.accesses.map((entry) => ({
              id: entry.id,
              actorId: entry.actorId,
              actorLabel: entry.actorLabel,
              actorRole: entry.actorRole,
              accessedAt: entry.accessedAt.toISOString(),
            })),
          }),
        );
      },
    );

    app.put(
      '/disputes/:chainDeliveryId/exhibits',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          description:
            'Requires ADMIN role. Assigns one or more evidence items belonging to the dispute into a named exhibit.',
          security: [{ bearerAuth: [] }],
          params: disputeIdParamsSchema,
          body: assignEvidenceExhibitBodySchema,
          response: {
            200: assignEvidenceExhibitResponseSchema,
            400: apiErrorResponseSchema,
            401: apiErrorResponseSchema,
            403: apiErrorResponseSchema,
            404: apiErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const result = await useCases.assignEvidenceExhibit({
          chainDeliveryId: request.params.chainDeliveryId,
          name: request.body.name,
          evidenceIds: request.body.evidenceIds,
        });
        void reply.status(200).send(
          ok({
            disputeId: result.disputeId,
            chainDeliveryId: result.chainDeliveryId.toString(),
            name: result.name,
            evidenceIds: result.evidenceIds,
          }),
        );
      },
    );

    app.get(
      '/disputes/:chainDeliveryId/exhibits',
      {
        preHandler: [authenticate, requireRole('ADMIN')],
        schema: {
          description:
            'Requires ADMIN role. Lists named exhibits and their assigned evidence items for a dispute.',
          security: [{ bearerAuth: [] }],
          params: disputeIdParamsSchema,
          response: {
            200: listCaseExhibitsResponseSchema,
            400: apiErrorResponseSchema,
            401: apiErrorResponseSchema,
            403: apiErrorResponseSchema,
            404: apiErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const result = await useCases.listCaseExhibits({
          chainDeliveryId: request.params.chainDeliveryId,
        });
        void reply.status(200).send(
          ok({
            disputeId: result.disputeId,
            chainDeliveryId: result.chainDeliveryId.toString(),
            exhibits: result.exhibits.map((group) => ({
              name: group.name,
              items: group.items.map((item) => ({
                evidenceId: item.evidenceId,
                hash: item.hash,
                contentType: item.contentType,
                uploadedBy: item.uploadedBy,
                createdAt: item.createdAt.toISOString(),
              })),
            })),
          }),
        );
      },
    );

    app.post(
      '/transactions/build/raise-dispute',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          body: raiseDisputeBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildRaiseDisputeTransaction({
          ...request.body,
          chainDeliveryId: BigInt(request.body.chainDeliveryId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/add-evidence-hash',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          body: addEvidenceHashBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope = await useCases.buildTransactions.buildAddEvidenceHashTransaction({
          ...request.body,
          chainDeliveryId: BigInt(request.body.chainDeliveryId),
        });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/resolve-dispute-refund-sender',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          body: resolveDisputeBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope =
          await useCases.buildTransactions.buildResolveDisputeRefundSenderTransaction({
            ...request.body,
            chainDeliveryId: BigInt(request.body.chainDeliveryId),
          });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/resolve-dispute-pay-driver',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          body: resolveDisputeBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope =
          await useCases.buildTransactions.buildResolveDisputePayDriverTransaction({
            ...request.body,
            chainDeliveryId: BigInt(request.body.chainDeliveryId),
          });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );

    app.post(
      '/transactions/build/resolve-dispute-split-funds',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          body: resolveDisputeSplitFundsBodySchema,
          response: { 200: transactionResponseSchema },
        },
      },
      async (request, reply) => {
        const xdrEnvelope =
          await useCases.buildTransactions.buildResolveDisputeSplitFundsTransaction({
            ...request.body,
            chainDeliveryId: BigInt(request.body.chainDeliveryId),
          });
        void reply.status(200).send(ok({ xdr: xdrEnvelope }));
      },
    );
  };
}
