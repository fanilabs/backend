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
}));

import { AppError } from '../../../shared/errors/app-error.js';
import {
  createCountEventTopicFrequencyUseCase,
  createGetProcessingDelayUseCase,
} from '../application/index.js';
import type { ProcessingDelayReader, ProcessingDelayRecord } from '../domain/index.js';
import { createIndexerReportRoutes } from './routes.js';

function buildApp(records: (ProcessingDelayRecord & { network: string })[]) {
  const processingDelayReader: ProcessingDelayReader = {
    async listEventTimings(filter) {
      return records
        .filter(
          (r) =>
            r.network === filter.network &&
            (filter.contractName === undefined || r.contractName === filter.contractName),
        )
        .map(({ contractName, ingestedAt, processedAt }) => ({
          contractName,
          ingestedAt,
          processedAt,
        }));
    },
  };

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

  const plugin = createIndexerReportRoutes({
    countEventTopicFrequency: createCountEventTopicFrequencyUseCase({
      eventTopicFrequencyReader: { countByPrimaryTopic: async () => [] },
    }),
    getProcessingDelay: createGetProcessingDelayUseCase({ processingDelayReader }),
    network: 'testnet',
  });

  return { app, plugin };
}

describe('GET /indexer/processing-delay (#847)', () => {
  it('measures processedAt minus ingestedAt per contract and counts unprocessed events as pending with no completed duration', async () => {
    const { app, plugin } = buildApp([
      {
        network: 'testnet',
        contractName: 'escrow',
        ingestedAt: new Date('2026-12-10T10:00:00.000Z'),
        processedAt: new Date('2026-12-10T10:00:02.000Z'),
      },
      {
        network: 'testnet',
        contractName: 'escrow',
        ingestedAt: new Date('2026-12-10T10:01:00.000Z'),
        processedAt: new Date('2026-12-10T10:01:06.000Z'),
      },
      {
        network: 'testnet',
        contractName: 'escrow',
        ingestedAt: new Date('2026-12-10T10:02:00.000Z'),
        processedAt: null,
      },
      {
        network: 'testnet',
        contractName: 'dispute-resolution',
        ingestedAt: new Date('2026-12-10T10:03:00.000Z'),
        processedAt: null,
      },
    ]);
    await app.register(plugin);

    const adminHeaders = { 'x-test-user-id': randomUUID(), 'x-test-user-role': 'ADMIN' };
    const customerHeaders = { 'x-test-user-id': randomUUID(), 'x-test-user-role': 'CUSTOMER' };

    try {
      const unauth = await app.inject({ method: 'GET', url: '/indexer/processing-delay' });
      expect(unauth.statusCode).toBe(401);

      const forbidden = await app.inject({
        method: 'GET',
        url: '/indexer/processing-delay',
        headers: customerHeaders,
      });
      expect(forbidden.statusCode).toBe(403);

      const badQuery = await app.inject({
        method: 'GET',
        url: '/indexer/processing-delay?unknown=1',
        headers: adminHeaders,
      });
      expect(badQuery.statusCode).toBe(400);

      const res = await app.inject({
        method: 'GET',
        url: '/indexer/processing-delay',
        headers: adminHeaders,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        data: [
          {
            contractName: 'dispute-resolution',
            processedCount: 0,
            pendingCount: 1,
            averageDelayMs: null,
            maxDelayMs: null,
          },
          {
            contractName: 'escrow',
            processedCount: 2,
            pendingCount: 1,
            averageDelayMs: 4000,
            maxDelayMs: 6000,
          },
        ],
      });

      const filtered = await app.inject({
        method: 'GET',
        url: '/indexer/processing-delay?contractName=escrow',
        headers: adminHeaders,
      });
      expect(filtered.statusCode).toBe(200);
      expect(filtered.json().data).toHaveLength(1);
      expect(filtered.json().data[0].contractName).toBe('escrow');
    } finally {
      await app.close();
    }
  });
});
