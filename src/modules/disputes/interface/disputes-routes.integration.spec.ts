import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { Keypair } from '@stellar/stellar-sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../app.js';
import { disconnectPrisma } from '../../../shared/database/index.js';
import { signAccessToken } from '../../../shared/jwt/index.js';
import { isDatabaseAvailable } from '../../../shared/testing/database.js';

const dbAvailable = await isDatabaseAvailable();

interface SuccessBody<T> {
  data: T;
}
interface ErrorBody {
  error: { code: string; message: string };
}

describe.skipIf(!dbAvailable)('dispute routes (integration)', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  const prisma = new PrismaClient();
  const createdChainIds: bigint[] = [];
  const createdEmails: string[] = [];

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
    if (createdChainIds.length > 0) {
      await prisma.evidence.deleteMany({
        where: { dispute: { chainDeliveryId: { in: createdChainIds } } },
      });
      await prisma.dispute.deleteMany({ where: { chainDeliveryId: { in: createdChainIds } } });
      await prisma.delivery.deleteMany({ where: { chainDeliveryId: { in: createdChainIds } } });
    }
    if (createdEmails.length > 0) {
      const users = await prisma.user.findMany({ where: { email: { in: createdEmails } } });
      const userIds = users.map((user) => user.id);
      await prisma.walletAddress.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
    await disconnectPrisma();
  });

  /** Registers a real account, logs in for a real access token, and links
   * a fresh Stellar address to it directly via Prisma (the wallet-linking
   * challenge/signature flow itself is covered by `users`' own integration
   * tests — this just needs a real, owned `wallet_addresses` row). */
  async function registerWithWallet(
    role: 'CUSTOMER' | 'ADMIN' = 'CUSTOMER',
  ): Promise<{ accessToken: string; userId: string; address: string }> {
    const email = `dispute-test-${randomUUID()}@example.com`;
    createdEmails.push(email);
    await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email, password: 'password123' },
    });
    if (role === 'ADMIN') {
      await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
    }
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email, password: 'password123' },
    });
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const address = Keypair.random().publicKey();
    await prisma.walletAddress.create({
      data: { userId: user.id, address, isPrimary: true, verifiedAt: new Date() },
    });
    return {
      accessToken: login.json<SuccessBody<{ accessToken: string }>>().data.accessToken,
      userId: user.id,
      address,
    };
  }

  function nextChainId(): bigint {
    const id = BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000));
    createdChainIds.push(id);
    return id;
  }

  // Dispute.chainDeliveryId is a foreign key into Delivery.chainDeliveryId,
  // so every seeded dispute needs its parent delivery row created first.
  async function seedDispute(raisedBy = `GRAISER-${randomUUID()}`) {
    const chainDeliveryId = nextChainId();
    await prisma.delivery.create({
      data: {
        chainDeliveryId,
        senderAddress: `GSENDER-${randomUUID()}`,
        recipientAddress: `GRECIPIENT-${randomUUID()}`,
        status: 'DISPUTED',
        origin: 'Lagos',
        destination: 'Accra',
        cargoCategory: 'GENERAL',
        weightGrams: 500,
        fragile: false,
        createdAtChain: new Date(),
      },
    });
    await prisma.dispute.create({
      data: { chainDeliveryId, status: 'OPEN', raisedBy, raisedAt: new Date() },
    });
    return chainDeliveryId;
  }

  it('averages resolved cases by UTC opening month and excludes open cases', async () => {
    const { accessToken } = await registerWithWallet('ADMIN');
    const raisedAt = new Date('1901-01-31T23:59:59Z');
    for (const duration of [2_000, 4_000]) {
      const chainDeliveryId = await seedDispute();
      await prisma.dispute.update({
        where: { chainDeliveryId },
        data: {
          raisedAt,
          status: 'RESOLVED_REFUND',
          resolvedAt: new Date(raisedAt.getTime() + duration),
        },
      });
    }
    const open = await seedDispute();
    await prisma.dispute.update({ where: { chainDeliveryId: open }, data: { raisedAt } });

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/disputes/resolution-times',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json<SuccessBody<Array<{ openingMonth: string }>>>().data)
      .toContainEqual({ openingMonth: '1901-01', sampleCount: 2, averageResolutionTimeMs: 3_000 });
  });

  it('removes an open dispute from the queue when its first evidence is stored', async () => {
    const { accessToken, address } = await registerWithWallet('ADMIN');
    const later = await seedDispute(address);
    const earlier = await seedDispute(address);
    const dispute = await prisma.dispute.update({
      where: { chainDeliveryId: earlier },
      data: { raisedAt: new Date('1901-01-01T00:00:00Z') },
    });

    const readQueue = async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/disputes/awaiting-evidence',
        headers: { authorization: `Bearer ${accessToken}` },
      });
      expect(response.statusCode).toBe(200);
      return response.json<SuccessBody<Array<{ chainDeliveryId: string }>>>().data
        .map((row) => row.chainDeliveryId)
        .filter((id) => id === earlier.toString() || id === later.toString());
    };

    expect(await readQueue()).toEqual([earlier.toString(), later.toString()]);
    await prisma.evidence.create({
      data: {
        disputeId: dispute.id,
        hash: 'a'.repeat(64),
        storageUrl: 'unused',
        contentType: 'image/png',
        uploadedBy: address,
      },
    });
    expect(await readQueue()).toEqual([later.toString()]);
  });

  it('orders simultaneous journal events by type and evidence ID', async () => {
    const chainDeliveryId = await seedDispute();
    const timestamp = new Date('2026-02-10T00:00:00Z');
    const dispute = await prisma.dispute.update({
      where: { chainDeliveryId },
      data: { raisedAt: timestamp, resolvedAt: timestamp, status: 'RESOLVED_PAYOUT' },
    });
    const earlierId = '10000000-0000-4000-a000-000000000001';
    const laterId = '20000000-0000-4000-a000-000000000001';
    const afterResolutionId = '30000000-0000-4000-a000-000000000001';
    await prisma.evidence.createMany({
      data: [laterId, earlierId, afterResolutionId].map((id) => ({
        id,
        disputeId: dispute.id,
        createdAt: id === afterResolutionId ? new Date(timestamp.getTime() + 1) : timestamp,
        hash: id.replaceAll('-', '').padEnd(64, '0'),
        storageUrl: 'unused',
        contentType: 'image/png',
        uploadedBy: dispute.raisedBy,
      })),
    });

    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/disputes/${chainDeliveryId}/journal`,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toEqual({
      chainDeliveryId: chainDeliveryId.toString(),
      events: [
        { type: 'opened', timestamp: timestamp.toISOString() },
        { type: 'evidence_submitted', timestamp: timestamp.toISOString(), evidenceId: earlierId },
        { type: 'evidence_submitted', timestamp: timestamp.toISOString(), evidenceId: laterId },
        { type: 'resolved', timestamp: timestamp.toISOString() },
        { type: 'evidence_submitted', timestamp: new Date(timestamp.getTime() + 1).toISOString(), evidenceId: afterResolutionId },
      ],
    });
  });

  it('gets a single dispute by chain delivery id, with an empty evidence list', async () => {
    const chainDeliveryId = await seedDispute();

    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/disputes/${chainDeliveryId.toString()}`,
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<SuccessBody<{ status: string; evidence: unknown[] }>>();
    expect(body.data.status).toBe('OPEN');
    expect(body.data.evidence).toEqual([]);
  });

  it('returns 404 for an unknown dispute', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/disputes/999999999999999' });

    expect(response.statusCode).toBe(404);
    expect(response.json<ErrorBody>().error.code).toBe('NOT_FOUND');
  });

  it('rejects an unauthenticated evidence upload', async () => {
    const chainDeliveryId = await seedDispute();

    const response = await app.inject({
      method: 'POST',
      url: `/api/v1/disputes/${chainDeliveryId.toString()}/evidence`,
      payload: {
        uploadedBy: 'G'.padEnd(56, 'A'),
        contentType: 'image/png',
        base64Content: Buffer.from('fake').toString('base64'),
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it('rejects an unauthenticated transaction-build request', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/raise-dispute',
      payload: { callerAddress: 'G'.padEnd(56, 'A'), chainDeliveryId: '1' },
    });

    expect(response.statusCode).toBe(401);
  });

  it('rejects uploading evidence attributed to an address the requester does not own', async () => {
    const chainDeliveryId = await seedDispute();
    const attacker = await registerWithWallet();
    const victimAddress = Keypair.random().publicKey();

    const response = await app.inject({
      method: 'POST',
      url: `/api/v1/disputes/${chainDeliveryId.toString()}/evidence`,
      headers: { authorization: `Bearer ${attacker.accessToken}` },
      payload: {
        uploadedBy: victimAddress,
        contentType: 'image/png',
        base64Content: Buffer.from('fake').toString('base64'),
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json<ErrorBody>().error.code).toBe('FORBIDDEN');
  });

  it('allows uploading evidence attributed to an address the requester owns, and restricts who can download it', async () => {
    const chainDeliveryId = await seedDispute();
    const uploader = await registerWithWallet();
    const stranger = await registerWithWallet();

    const uploadResponse = await app.inject({
      method: 'POST',
      url: `/api/v1/disputes/${chainDeliveryId.toString()}/evidence`,
      headers: { authorization: `Bearer ${uploader.accessToken}` },
      payload: {
        uploadedBy: uploader.address,
        contentType: 'image/png',
        base64Content: Buffer.from('real-evidence').toString('base64'),
      },
    });
    expect(uploadResponse.statusCode).toBe(200);
    const evidenceId = uploadResponse.json<SuccessBody<{ evidenceId: string }>>().data.evidenceId;

    const strangerDownload = await app.inject({
      method: 'GET',
      url: `/api/v1/disputes/evidence/${evidenceId}/download`,
      headers: { authorization: `Bearer ${stranger.accessToken}` },
    });
    expect(strangerDownload.statusCode).toBe(403);

    const ownerDownload = await app.inject({
      method: 'GET',
      url: `/api/v1/disputes/evidence/${evidenceId}/download`,
      headers: { authorization: `Bearer ${uploader.accessToken}` },
    });
    expect(ownerDownload.statusCode).toBe(200);
    expect(ownerDownload.body).toBe('real-evidence');
  });

  it("allows the dispute's raiser to download evidence someone else uploaded, and always allows ADMIN", async () => {
    const raiser = await registerWithWallet();
    const chainDeliveryId = await seedDispute(raiser.address);
    const uploader = await registerWithWallet();
    const admin = await registerWithWallet('ADMIN');

    const uploadResponse = await app.inject({
      method: 'POST',
      url: `/api/v1/disputes/${chainDeliveryId.toString()}/evidence`,
      headers: { authorization: `Bearer ${uploader.accessToken}` },
      payload: {
        uploadedBy: uploader.address,
        contentType: 'image/png',
        base64Content: Buffer.from('other-party-evidence').toString('base64'),
      },
    });
    const evidenceId = uploadResponse.json<SuccessBody<{ evidenceId: string }>>().data.evidenceId;

    const raiserDownload = await app.inject({
      method: 'GET',
      url: `/api/v1/disputes/evidence/${evidenceId}/download`,
      headers: { authorization: `Bearer ${raiser.accessToken}` },
    });
    expect(raiserDownload.statusCode).toBe(200);

    const adminDownload = await app.inject({
      method: 'GET',
      url: `/api/v1/disputes/evidence/${evidenceId}/download`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(adminDownload.statusCode).toBe(200);
  });

  it('rejects non-admin users from resolve-dispute-refund-sender endpoint with 403', async () => {
    const customer = await registerWithWallet('CUSTOMER');
    const chainDeliveryId = await seedDispute();

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/resolve-dispute-refund-sender',
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: {
        callerAddress: customer.address,
        chainDeliveryId: chainDeliveryId.toString(),
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json<ErrorBody>().error.code).toBe('FORBIDDEN');
  });

  it('rejects non-admin users from resolve-dispute-pay-driver endpoint with 403', async () => {
    const customer = await registerWithWallet('CUSTOMER');
    const chainDeliveryId = await seedDispute();

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/resolve-dispute-pay-driver',
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: {
        callerAddress: customer.address,
        chainDeliveryId: chainDeliveryId.toString(),
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json<ErrorBody>().error.code).toBe('FORBIDDEN');
  });

  it('rejects non-admin users from resolve-dispute-split-funds endpoint with 403', async () => {
    const customer = await registerWithWallet('CUSTOMER');
    const chainDeliveryId = await seedDispute();

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/resolve-dispute-split-funds',
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: {
        callerAddress: customer.address,
        chainDeliveryId: chainDeliveryId.toString(),
        senderShareBps: 5000,
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json<ErrorBody>().error.code).toBe('FORBIDDEN');
  });

  it('rejects unauthenticated requests to resolve-dispute-split-funds endpoint', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/resolve-dispute-split-funds',
      payload: {
        callerAddress: Keypair.random().publicKey(),
        chainDeliveryId: '1',
        senderShareBps: 5000,
      },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json<ErrorBody>().error.code).toBe('UNAUTHORIZED');
  });

  it('allows admin users to access resolve-dispute-refund-sender endpoint', async () => {
    const admin = await registerWithWallet('ADMIN');
    const chainDeliveryId = await seedDispute();

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/resolve-dispute-refund-sender',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        callerAddress: admin.address,
        chainDeliveryId: chainDeliveryId.toString(),
      },
    });

    expect([200, 502]).toContain(response.statusCode);
  });

  it('allows admin users to access resolve-dispute-pay-driver endpoint', async () => {
    const admin = await registerWithWallet('ADMIN');
    const chainDeliveryId = await seedDispute();

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/resolve-dispute-pay-driver',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        callerAddress: admin.address,
        chainDeliveryId: chainDeliveryId.toString(),
      },
    });

    expect([200, 502]).toContain(response.statusCode);
  });

  it('allows admin users to access resolve-dispute-split-funds endpoint', async () => {
    const admin = await registerWithWallet('ADMIN');
    const chainDeliveryId = await seedDispute();

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/resolve-dispute-split-funds',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        callerAddress: admin.address,
        chainDeliveryId: chainDeliveryId.toString(),
        senderShareBps: 5000,
      },
    });

    expect([200, 502]).toContain(response.statusCode);
  });

  it('rejects out-of-range split shares with VALIDATION_ERROR', async () => {
    const admin = await registerWithWallet('ADMIN');
    const chainDeliveryId = await seedDispute();

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/resolve-dispute-split-funds',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        callerAddress: admin.address,
        chainDeliveryId: chainDeliveryId.toString(),
        senderShareBps: 12_000,
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json<ErrorBody>().error.code).toBe('VALIDATION_ERROR');
  });

  it('allows non-admin users to access raise-dispute and add-evidence-hash endpoints', async () => {
    const customer = await registerWithWallet('CUSTOMER');
    const chainDeliveryId = await seedDispute();

    const raiseResponse = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/raise-dispute',
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: {
        callerAddress: customer.address,
        chainDeliveryId: chainDeliveryId.toString(),
      },
    });

    expect([200, 502]).toContain(raiseResponse.statusCode);

    const addEvidenceResponse = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/add-evidence-hash',
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: {
        callerAddress: customer.address,
        chainDeliveryId: chainDeliveryId.toString(),
        evidenceHash: 'a'.repeat(64),
      },
    });

    expect([200, 502]).toContain(addEvidenceResponse.statusCode);
  });

  // docs/API_REFERENCE.md: with DISPUTE_RESOLUTION_CONTRACT_ID unset (its
  // .env.example default, and the default in this test process), the build
  // endpoints must return 502 BLOCKCHAIN_ERROR naming the missing variable —
  // the createUnconfiguredContractClient() fallback in ../index.ts — rather
  // than a generic failure. Fails if that fallback wiring is removed.
  it('returns 502 BLOCKCHAIN_ERROR from a build endpoint when the contract id is unconfigured', async () => {
    const token = signAccessToken({ sub: randomUUID(), role: 'ADMIN' });

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/raise-dispute',
      headers: { authorization: `Bearer ${token}` },
      payload: { callerAddress: Keypair.random().publicKey(), chainDeliveryId: '1' },
    });

    expect(response.statusCode).toBe(502);
    const body = response.json<ErrorBody>();
    expect(body.error.code).toBe('BLOCKCHAIN_ERROR');
    expect(body.error.message).toContain('DISPUTE_RESOLUTION_CONTRACT_ID');
  });
});
