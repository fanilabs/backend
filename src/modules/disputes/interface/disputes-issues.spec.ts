import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/http/index.js', () => ({
  ok: <T>(data: T) => ({ data }),
  authenticate: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.headers['x-test-user-id'];
    const role = request.headers['x-test-user-role'];
    if (typeof userId !== 'string' || typeof role !== 'string') {
      return reply
        .status(401)
        .send({ requestId: 'test-req', error: { code: 'UNAUTHORIZED', message: 'Unauthorized' } });
    }
    (request as FastifyRequest & { user?: { id: string; role: string } }).user = {
      id: userId,
      role,
    };
  },
  requireRole: (requiredRole: string) => async (request: FastifyRequest, reply: FastifyReply) => {
    const user = (request as FastifyRequest & { user?: { id: string; role: string } }).user;
    if (!user) {
      return reply
        .status(401)
        .send({ requestId: 'test-req', error: { code: 'UNAUTHORIZED', message: 'Unauthorized' } });
    }
    if (user.role !== requiredRole) {
      return reply
        .status(403)
        .send({ requestId: 'test-req', error: { code: 'FORBIDDEN', message: 'Forbidden' } });
    }
  },
  requireUser: (request: FastifyRequest) => {
    const user = (request as FastifyRequest & { user?: { id: string; role: string } }).user;
    if (!user) throw new Error('Missing user');
    return user;
  },
}));

import { AppError } from '../../../shared/errors/app-error.js';
import {
  createAssignEvidenceExhibitUseCase,
  createListCaseExhibitsUseCase,
} from '../application/case-exhibits.js';
import { createDownloadEvidenceUseCase } from '../application/download-evidence.js';
import { createGetEvidenceAccessAuditUseCase } from '../application/get-evidence-access-audit.js';
import { createGetFirstEvidenceDelayUseCase } from '../application/get-first-evidence-delay.js';
import {
  buildDispute,
  buildEvidence,
  createFakeEvidenceStorage,
  createFakeWalletOwnershipRepository,
  createInMemoryDisputeRepository,
  createInMemoryEvidenceRepository,
} from '../application/__fixtures__/fakes.js';
import type {
  EvidenceAccessAuditEntry,
  EvidenceAccessAuditPort,
  EvidenceExhibitItem,
  EvidenceExhibitRepository,
  FirstEvidenceDelayReader,
} from '../domain/index.js';
import { createDisputeRoutes, type DisputeUseCases } from './routes.js';

function createFakeAccessAuditPort(): EvidenceAccessAuditPort {
  const entries: EvidenceAccessAuditEntry[] = [];
  return {
    async recordAccess(input) {
      entries.push({
        id: randomUUID(),
        evidenceId: input.evidenceId,
        actorId: input.actorId,
        actorLabel: `${input.actorId}@example.com`,
        actorRole: input.actorRole,
        accessedAt: new Date(),
      });
    },
    async listAccessesByEvidenceId(evidenceId) {
      return entries.filter((entry) => entry.evidenceId === evidenceId);
    },
  };
}

function createFakeExhibitRepository(
  evidenceRepository: ReturnType<typeof createInMemoryEvidenceRepository>,
): EvidenceExhibitRepository {
  const exhibits = new Map<string, string>();
  return {
    async findItemsByIds(evidenceIds) {
      const result: EvidenceExhibitItem[] = [];
      for (const id of evidenceIds) {
        const ev = await evidenceRepository.findById(id);
        if (!ev) continue;
        result.push({
          evidenceId: ev.id,
          disputeId: ev.disputeId,
          hash: ev.hash,
          contentType: ev.contentType,
          uploadedBy: ev.uploadedBy,
          createdAt: ev.createdAt,
          exhibitName: exhibits.get(ev.id) ?? null,
        });
      }
      return result;
    },
    async assignExhibit(evidenceIds, exhibitName) {
      for (const id of evidenceIds) {
        exhibits.set(id, exhibitName);
      }
    },
    async listExhibitsByDisputeId(disputeId) {
      const items = await evidenceRepository.listByDisputeId(disputeId);
      return items
        .filter((ev) => exhibits.has(ev.id))
        .map((ev) => ({
          evidenceId: ev.id,
          disputeId: ev.disputeId,
          hash: ev.hash,
          contentType: ev.contentType,
          uploadedBy: ev.uploadedBy,
          createdAt: ev.createdAt,
          exhibitName: exhibits.get(ev.id) ?? null,
        }));
    },
  };
}

async function buildTestApp() {
  const disputeRepository = createInMemoryDisputeRepository();
  const evidenceRepository = createInMemoryEvidenceRepository();
  const evidenceStorage = createFakeEvidenceStorage();
  const walletOwnershipRepository = createFakeWalletOwnershipRepository();
  const evidenceAccessAudit = createFakeAccessAuditPort();
  const evidenceExhibitRepository = createFakeExhibitRepository(evidenceRepository);

  const firstEvidenceDelayReader: FirstEvidenceDelayReader = {
    async listFirstEvidenceTimings() {
      const result: { raisedAt: Date; firstEvidenceAt: Date | null }[] = [];
      for (const chainId of [1n, 2n, 3n, 4n]) {
        const dispute = await disputeRepository.findByChainDeliveryId(chainId);
        if (!dispute) continue;
        const evs = await evidenceRepository.listByDisputeId(dispute.id);
        const sorted = [...evs].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        result.push({
          raisedAt: dispute.raisedAt,
          firstEvidenceAt: sorted[0]?.createdAt ?? null,
        });
      }
      return result;
    },
  };

  const useCases = {
    getFirstEvidenceDelay: createGetFirstEvidenceDelayUseCase(firstEvidenceDelayReader),
    downloadEvidence: createDownloadEvidenceUseCase({
      evidenceRepository,
      evidenceStorage,
      disputeRepository,
      walletOwnershipRepository,
      evidenceAccessAudit,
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
  } as unknown as DisputeUseCases;

  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        requestId: 'test-req',
        error: { code: error.code, message: error.message },
      });
    }
    const statusCode =
      typeof (error as { statusCode?: number }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;
    return reply.status(statusCode).send({
      requestId: 'test-req',
      error: {
        code: statusCode === 400 ? 'VALIDATION_ERROR' : 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : 'Internal error',
      },
    });
  });
  await app.register(createDisputeRoutes(useCases, { evidenceMaxBytes: 1024 * 1024 }));

  const adminHeaders = { 'x-test-user-id': randomUUID(), 'x-test-user-role': 'ADMIN' };
  const customerId = randomUUID();
  const customerHeaders = { 'x-test-user-id': customerId, 'x-test-user-role': 'CUSTOMER' };
  const strangerHeaders = { 'x-test-user-id': randomUUID(), 'x-test-user-role': 'CUSTOMER' };

  return {
    app,
    disputeRepository,
    evidenceRepository,
    evidenceStorage,
    adminHeaders,
    customerId,
    customerHeaders,
    strangerHeaders,
  };
}

describe('Dispute routes — #872, #871, #870 (Fastify injection)', () => {
  it('#872: measures earliest evidence minus dispute opening by week and reports cases without evidence separately', async () => {
    const { app, disputeRepository, evidenceRepository, adminHeaders, customerHeaders } =
      await buildTestApp();

    try {
      const d1 = buildDispute({
        chainDeliveryId: 1n,
        raisedAt: new Date('2026-12-08T10:00:00.000Z'),
      });
      const d2 = buildDispute({
        chainDeliveryId: 2n,
        raisedAt: new Date('2026-12-09T10:00:00.000Z'),
      });
      const d3 = buildDispute({
        chainDeliveryId: 3n,
        raisedAt: new Date('2026-12-15T10:00:00.000Z'),
      });
      disputeRepository.seed(d1);
      disputeRepository.seed(d2);
      disputeRepository.seed(d3);

      evidenceRepository.seed(
        buildEvidence({
          disputeId: d1.id,
          createdAt: new Date('2026-12-08T10:00:10.000Z'),
        }),
      );
      evidenceRepository.seed(
        buildEvidence({
          disputeId: d1.id,
          createdAt: new Date('2026-12-08T10:05:00.000Z'),
        }),
      );

      const unauth = await app.inject({ method: 'GET', url: '/disputes/first-evidence-delay' });
      expect(unauth.statusCode).toBe(401);

      const forbidden = await app.inject({
        method: 'GET',
        url: '/disputes/first-evidence-delay',
        headers: customerHeaders,
      });
      expect(forbidden.statusCode).toBe(403);

      const badQuery = await app.inject({
        method: 'GET',
        url: '/disputes/first-evidence-delay?unexpected=1',
        headers: adminHeaders,
      });
      expect(badQuery.statusCode).toBe(400);

      const okRes = await app.inject({
        method: 'GET',
        url: '/disputes/first-evidence-delay',
        headers: adminHeaders,
      });
      expect(okRes.statusCode).toBe(200);
      expect(okRes.json()).toEqual({
        data: {
          withoutEvidenceCount: 2,
          weeks: [
            {
              openingWeek: '2026-12-07',
              sampleCount: 1,
              averageDelayMs: 10_000,
              withoutEvidenceCount: 1,
            },
            {
              openingWeek: '2026-12-14',
              sampleCount: 0,
              averageDelayMs: null,
              withoutEvidenceCount: 1,
            },
          ],
        },
      });
    } finally {
      await app.close();
    }
  });

  it('#871: records restricted audit event on successful download and never counts denied requests', async () => {
    const {
      app,
      disputeRepository,
      evidenceRepository,
      evidenceStorage,
      adminHeaders,
      customerId,
      customerHeaders,
      strangerHeaders,
    } = await buildTestApp();

    try {
      const dispute = buildDispute({
        chainDeliveryId: 10n,
        status: 'OPEN',
        raisedByUserId: customerId,
      });
      disputeRepository.seed(dispute);

      const { storageUrl } = await evidenceStorage.save({
        disputeId: dispute.id,
        contentType: 'application/pdf',
        bytes: Buffer.from('%PDF-1.4 test'),
      });
      const evidence = buildEvidence({
        disputeId: dispute.id,
        storageUrl,
        contentType: 'application/pdf',
        uploadedByUserId: customerId,
      });
      evidenceRepository.seed(evidence);

      const unauthRes = await app.inject({
        method: 'GET',
        url: `/disputes/evidence/${evidence.id}/download`,
      });
      expect(unauthRes.statusCode).toBe(401);

      const deniedRes = await app.inject({
        method: 'GET',
        url: `/disputes/evidence/${evidence.id}/download`,
        headers: strangerHeaders,
      });
      expect(deniedRes.statusCode).toBe(403);

      const auditBefore = await app.inject({
        method: 'GET',
        url: `/disputes/evidence/${evidence.id}/access-audit`,
        headers: adminHeaders,
      });
      expect(auditBefore.statusCode).toBe(200);
      expect(auditBefore.json().data.accesses).toHaveLength(0);

      const okRes = await app.inject({
        method: 'GET',
        url: `/disputes/evidence/${evidence.id}/download`,
        headers: customerHeaders,
      });
      expect(okRes.statusCode).toBe(200);

      const nonAdminAudit = await app.inject({
        method: 'GET',
        url: `/disputes/evidence/${evidence.id}/access-audit`,
        headers: customerHeaders,
      });
      expect(nonAdminAudit.statusCode).toBe(403);

      const auditAfter = await app.inject({
        method: 'GET',
        url: `/disputes/evidence/${evidence.id}/access-audit`,
        headers: adminHeaders,
      });
      expect(auditAfter.statusCode).toBe(200);
      expect(auditAfter.json().data.accesses).toHaveLength(1);
      expect(auditAfter.json().data.accesses[0]).toMatchObject({
        actorId: customerId,
        actorRole: 'CUSTOMER',
      });
    } finally {
      await app.close();
    }
  });

  it('#870: assigns evidence items to a named exhibit and rejects items from another case', async () => {
    const { app, disputeRepository, evidenceRepository, adminHeaders, customerHeaders } =
      await buildTestApp();

    try {
      const caseA = buildDispute({ chainDeliveryId: 100n });
      const caseB = buildDispute({ chainDeliveryId: 200n });
      disputeRepository.seed(caseA);
      disputeRepository.seed(caseB);

      const evA1 = buildEvidence({
        disputeId: caseA.id,
        createdAt: new Date('2026-12-10T10:00:00.000Z'),
      });
      const evA2 = buildEvidence({
        disputeId: caseA.id,
        createdAt: new Date('2026-12-10T10:05:00.000Z'),
      });
      const evB1 = buildEvidence({
        disputeId: caseB.id,
        createdAt: new Date('2026-12-10T10:10:00.000Z'),
      });
      evidenceRepository.seed(evA1);
      evidenceRepository.seed(evA2);
      evidenceRepository.seed(evB1);

      const forbidden = await app.inject({
        method: 'PUT',
        url: '/disputes/100/exhibits',
        headers: customerHeaders,
        payload: { name: 'Exhibit A', evidenceIds: [evA1.id] },
      });
      expect(forbidden.statusCode).toBe(403);

      const crossCase = await app.inject({
        method: 'PUT',
        url: '/disputes/100/exhibits',
        headers: adminHeaders,
        payload: { name: 'Exhibit A', evidenceIds: [evA1.id, evB1.id] },
      });
      expect(crossCase.statusCode).toBe(400);

      const assignRes = await app.inject({
        method: 'PUT',
        url: '/disputes/100/exhibits',
        headers: adminHeaders,
        payload: { name: 'Exhibit A', evidenceIds: [evA1.id, evA2.id] },
      });
      expect(assignRes.statusCode).toBe(200);
      expect(assignRes.json()).toEqual({
        data: {
          disputeId: caseA.id,
          chainDeliveryId: '100',
          name: 'Exhibit A',
          evidenceIds: [evA1.id, evA2.id],
        },
      });

      const listRes = await app.inject({
        method: 'GET',
        url: '/disputes/100/exhibits',
        headers: adminHeaders,
      });
      expect(listRes.statusCode).toBe(200);
      expect(listRes.json().data.exhibits).toHaveLength(1);
      expect(listRes.json().data.exhibits[0].name).toBe('Exhibit A');
      expect(
        listRes.json().data.exhibits[0].items.map((i: { evidenceId: string }) => i.evidenceId),
      ).toEqual([evA1.id, evA2.id]);
    } finally {
      await app.close();
    }
  });
});
