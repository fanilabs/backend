import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { PrismaClient } from '@prisma/client';
import { createGetDisputeJournalUseCase } from './application/get-dispute-journal.js';
import { createListDisputesAwaitingEvidenceUseCase } from './application/list-disputes-awaiting-evidence.js';
import { createGetResolutionTimesUseCase } from './application/get-resolution-times.js';
import { createPrismaDisputeReviewReader } from './infrastructure/prisma-review-reader.js';
import { accessSync, constants, mkdirSync } from 'node:fs';
import { getConfig } from '../../shared/config/index.js';
import { getSorobanClient } from '../../blockchain/index.js';
import { BlockchainError } from '../../shared/errors/index.js';
import {
  createAssignEvidenceExhibitUseCase,
  createBuildDisputeTransactionsUseCases,
  createDownloadEvidenceUseCase,
  createGetCaseJournalUseCase,
  createGetDisputeUseCase,
  createGetEvidenceAccessAuditUseCase,
  createGetFirstEvidenceDelayUseCase,
  createFindReusedEvidenceHashUseCase,
  createGetEvidenceConfirmationReconciliationUseCase,
  createGetEvidenceContentTypeSummaryUseCase,
  createGetEvidenceManifestUseCase,
  createGetResolverOutcomesUseCase,
  createListCaseExhibitsUseCase,
  createSyncDisputeFromEventUseCase,
  createUploadEvidenceUseCase,
} from './application/index.js';
import {
  createLocalEvidenceStorage,
  createPrismaDisputeRepository,
  createPrismaEvidenceAccessAuditRepository,
  createPrismaEvidenceExhibitRepository,
  createPrismaEvidenceHashIndex,
  createPrismaEvidenceRepository,
  createPrismaFirstEvidenceDelayReader,
  createPrismaResolutionOutcomeReader,
  createPrismaWalletOwnershipRepository,
  createSorobanDisputeContractClient,
  createSorobanEscrowStateReader,
  subscribeDisputeEventSync,
} from './infrastructure/index.js';
import { createDisputeReports } from './application/dispute-reports.js';
import { createPrismaDisputeReportReader } from './infrastructure/prisma-dispute-report-reader.js';
import { createDisputeReportRoutes } from './interface/report-routes.js';
import { createDisputeRoutes } from './interface/routes.js';
import type {
  DisputeContractReader,
  DisputeEscrowStateReader,
  DisputeTransactionBuilder,
} from './domain/index.js';

/** Same "fail loudly, not at boot" fallback as escrow/fleet/deliveries'
 * createUnconfiguredContractClient — used when DISPUTE_RESOLUTION_CONTRACT_ID
 * is left blank (.env.example default). */
function createUnconfiguredContractClient(): DisputeContractReader & DisputeTransactionBuilder {
  const fail = (): never => {
    throw new BlockchainError(
      'DISPUTE_RESOLUTION_CONTRACT_ID is not configured — this environment has no dispute_resolution_contract deployment to call.',
    );
  };
  return {
    getDispute: fail,
    buildRaiseDispute: fail,
    buildAddEvidenceHash: fail,
    buildResolveDisputeRefundSender: fail,
    buildResolveDisputePayDriver: fail,
    buildResolveDisputeSplitFunds: fail,
  };
}

/** Same fallback shape as above, for the escrow-state reader added to
 * disambiguate `escrow.dispute_resolved` (see
 * `sync-dispute-from-event.ts`'s header comment) — used when
 * `ESCROW_CONTRACT_ID` is left blank. */
function createUnconfiguredEscrowStateReader(): DisputeEscrowStateReader {
  return {
    getEscrowStatus(): Promise<never> {
      return Promise.reject(
        new BlockchainError(
          'ESCROW_CONTRACT_ID is not configured — this environment has no escrow_contract deployment to call.',
        ),
      );
    },
  };
}

/**
 * Fails fast at boot rather than on the first evidence upload — the
 * historical bug here was a root-owned `/app/storage/evidence` that the
 * `node` user couldn't `mkdir` into, which only surfaced as an unmapped 500
 * on `POST /disputes/:id/evidence` the first time someone actually tried to
 * upload something. Consistent with the fail-fast posture env.ts already
 * applies to missing/invalid configuration (docs/DEPLOYMENT.md).
 */
function assertEvidenceStorageWritable(dir: string): void {
  try {
    mkdirSync(dir, { recursive: true });
    accessSync(dir, constants.W_OK);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `EVIDENCE_STORAGE_DIR (${dir}) is not writable by the running process — dispute evidence ` +
        `uploads would fail on first use. Fix directory ownership/permissions before starting ` +
        `(see docs/DEPLOYMENT.md § Health Checks). Underlying error: ${reason}`,
    );
  }
}

export function createDisputesModule(prisma: PrismaClient): FastifyPluginAsyncZod {
  const config = getConfig();
  assertEvidenceStorageWritable(config.EVIDENCE_STORAGE_DIR);
  const disputeRepository = createPrismaDisputeRepository(prisma);
  const evidenceRepository = createPrismaEvidenceRepository(prisma);
  const evidenceStorage = createLocalEvidenceStorage(config.EVIDENCE_STORAGE_DIR);
  const walletOwnershipRepository = createPrismaWalletOwnershipRepository(prisma);
  const contractClient = config.DISPUTE_RESOLUTION_CONTRACT_ID
    ? createSorobanDisputeContractClient(getSorobanClient(), config.DISPUTE_RESOLUTION_CONTRACT_ID)
    : createUnconfiguredContractClient();
  const escrowStateReader = config.ESCROW_CONTRACT_ID
    ? createSorobanEscrowStateReader(getSorobanClient(), config.ESCROW_CONTRACT_ID)
    : createUnconfiguredEscrowStateReader();

  const syncDisputeFromEvent = createSyncDisputeFromEventUseCase({
    disputeRepository,
    escrowStateReader,
    walletOwnershipRepository,
  });
  subscribeDisputeEventSync(syncDisputeFromEvent);

  const evidenceAccessAudit = createPrismaEvidenceAccessAuditRepository(prisma);
  const evidenceExhibitRepository = createPrismaEvidenceExhibitRepository(prisma);

  const reviewReader = createPrismaDisputeReviewReader(prisma);
  const useCases = {
    getDisputeJournal: createGetDisputeJournalUseCase(reviewReader),
    listDisputesAwaitingEvidence: createListDisputesAwaitingEvidenceUseCase(reviewReader),
    getResolutionTimes: createGetResolutionTimesUseCase(reviewReader),
    getFirstEvidenceDelay: createGetFirstEvidenceDelayUseCase(
      createPrismaFirstEvidenceDelayReader(prisma),
    ),
    getDispute: createGetDisputeUseCase({
      disputeRepository,
      evidenceRepository,
      contractReader: contractClient,
    }),
    getCaseJournal: createGetCaseJournalUseCase({
      disputeRepository,
      evidenceRepository,
    }),
    getResolverOutcomes: createGetResolverOutcomesUseCase({
      resolutionOutcomeReader: createPrismaResolutionOutcomeReader(prisma),
    }),
    findReusedEvidenceHash: createFindReusedEvidenceHashUseCase({
      evidenceHashIndex: createPrismaEvidenceHashIndex(prisma),
    }),
    getEvidenceConfirmationReconciliation: createGetEvidenceConfirmationReconciliationUseCase({
      reader: reviewReader,
      contractReader: contractClient,
    }),
    getEvidenceContentTypeSummary: createGetEvidenceContentTypeSummaryUseCase(reviewReader),
    getEvidenceManifest: createGetEvidenceManifestUseCase({
      disputeRepository,
      evidenceRepository,
      walletOwnershipRepository,
    }),
    getEvidenceAccessAudit: createGetEvidenceAccessAuditUseCase({
      evidenceRepository,
      evidenceAccessAudit,
    }),
    assignEvidenceExhibit: createAssignEvidenceExhibitUseCase({
      disputeRepository,
      evidenceExhibitRepository,
    }),
    listCaseExhibits: createListCaseExhibitsUseCase({
      disputeRepository,
      evidenceExhibitRepository,
    }),
    uploadEvidence: createUploadEvidenceUseCase({
      disputeRepository,
      evidenceRepository,
      evidenceStorage,
      walletOwnershipRepository,
    }),
    downloadEvidence: createDownloadEvidenceUseCase({
      evidenceRepository,
      evidenceStorage,
      disputeRepository,
      walletOwnershipRepository,
      evidenceAccessAudit,
    }),
    markEvidenceReviewed: createMarkEvidenceReviewedUseCase({
      disputeRepository,
      evidenceRepository,
    }),
    buildTransactions: createBuildDisputeTransactionsUseCases({
      transactionBuilder: contractClient,
      disputeRepository,
    }),
  };

  const reports = createDisputeReports(createPrismaDisputeReportReader(prisma));

  return async (app) => {
    await app.register(
      createDisputeRoutes(useCases, {
        evidenceMaxBytes: config.EVIDENCE_MAX_BYTES,
      }),
    );
    await app.register(createDisputeReportRoutes(reports));
  };
}
