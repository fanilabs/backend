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

describe.skipIf(!dbAvailable)('fleet routes (integration)', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  const prisma = new PrismaClient();
  const createdChainIds: bigint[] = [];

  let readerId: string;
  let readerHeaders: { authorization: string };

  beforeAll(async () => {
    app = await buildApp();
    const user = await prisma.user.create({
      data: { email: `${randomUUID()}@example.com`, passwordHash: 'fixture' },
    });
    readerId = user.id;
    readerHeaders = { authorization: `Bearer ${signAccessToken({ sub: user.id, role: user.role })}` };
  });

  afterAll(async () => {
    await app.close();
    if (createdChainIds.length > 0) {
      await prisma.fleet.deleteMany({ where: { chainFleetId: { in: createdChainIds } } });
    }
    if (readerId) await prisma.user.delete({ where: { id: readerId } });
    await prisma.$disconnect();
    await disconnectPrisma();
  });

  function nextChainId(): bigint {
    const id = BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000));
    createdChainIds.push(id);
    return id;
  }

  async function seedFleet(
    ownerAddress = `GOWNER-${randomUUID()}`,
    treasuryAddress = `GTREASURY-${randomUUID()}`,
  ) {
    const chainFleetId = nextChainId();
    await prisma.fleet.create({
      data: {
        chainFleetId,
        ownerAddress,
        treasuryAddress,
      },
    });
    return chainFleetId;
  }

  it('retrieves all fleets for one owner across pages', async () => {
    const ownerAddress = Keypair.random().publicKey();
    const firstId = await seedFleet(ownerAddress);
    const secondId = await seedFleet(ownerAddress);
    await seedFleet();

    const ids: string[] = [];
    for (const page of [1, 2, 3]) {
      const response = await app.inject({
        method: 'GET',
        url: `/api/v1/fleets?ownerAddress=${ownerAddress}&page=${page}&limit=1`,
        headers: readerHeaders,
      });
      expect(response.statusCode).toBe(200);
      const { data } = response.json<SuccessBody<{ chainFleetId: string }[]>>();
      ids.push(...data.map((fleet) => fleet.chainFleetId));
    }
    expect(ids.sort()).toEqual([firstId.toString(), secondId.toString()].sort());
  });

  it('returns only fleets whose treasury exactly matches the wallet', async () => {
    const treasuryAddress = Keypair.random().publicKey();
    const firstId = await seedFleet(undefined, treasuryAddress);
    const secondId = await seedFleet(undefined, treasuryAddress);
    await seedFleet(undefined, treasuryAddress.toLowerCase());
    await seedFleet(treasuryAddress);

    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/fleets/by-treasury?treasuryAddress=${treasuryAddress}`,
      headers: readerHeaders,
    });
    expect(response.statusCode).toBe(200);
    const { data } = response.json<SuccessBody<{ chainFleetId: string }[]>>();
    expect(data.map((fleet) => fleet.chainFleetId).sort()).toEqual(
      [firstId.toString(), secondId.toString()].sort(),
    );
  });

  it('summarizes recorded acceptance latency and excludes unaccepted invitations', async () => {
    const chainFleetId = await seedFleet();
    const { id: fleetId } = await prisma.fleet.findUniqueOrThrow({ where: { chainFleetId } });
    const invitedAt = new Date('2025-01-01T00:00:00Z');
    await prisma.fleetDriver.createMany({
      data: [
        { fleetId, driverAddress: 'accepted', status: 'ACTIVE', invitedAt,
          acceptedAt: new Date(invitedAt.getTime() + 1_000) },
        { fleetId, driverAddress: 'accepted-then-removed', status: 'ACTIVE', invitedAt,
          acceptedAt: new Date(invitedAt.getTime() + 3_000), removedAt: new Date() },
        { fleetId, driverAddress: 'pending', invitedAt },
      ],
    });

    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/fleets/${chainFleetId}/invitation-latency`,
      headers: readerHeaders,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      data: { count: 2, averageMs: 2_000, minMs: 1_000, maxMs: 3_000 },
    });
  });

  it('exports CSV headers for an empty roster and escapes persisted fields', async () => {
    const chainFleetId = await seedFleet();
    const url = `/api/v1/fleets/${chainFleetId}/roster.csv`;
    const empty = await app.inject({ method: 'GET', url, headers: readerHeaders });
    expect(empty.statusCode).toBe(200);
    expect(empty.headers['content-type']).toMatch(/^text\/csv/);
    expect(empty.body).toBe('driverAddress,status\r\n');

    const { id: fleetId } = await prisma.fleet.findUniqueOrThrow({ where: { chainFleetId } });
    await prisma.fleetDriver.create({
      data: { fleetId, driverAddress: 'driver,"quoted"\nline', status: 'ACTIVE' },
    });
    const populated = await app.inject({ method: 'GET', url, headers: readerHeaders });
    expect(populated.statusCode).toBe(200);
    expect(populated.body).toBe('driverAddress,status\r\n"driver,""quoted""\nline",ACTIVE\r\n');
  });

  it('gets a single fleet by chain fleet id', async () => {
    const chainFleetId = await seedFleet();

    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/fleets/${chainFleetId.toString()}`,
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<SuccessBody<{ chainFleetId: string; totalActiveDrivers: number }>>();
    expect(body.data.chainFleetId).toBe(chainFleetId.toString());
    expect(body.data.totalActiveDrivers).toBe(0);
  });

  it('returns 404 for an unknown fleet', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/fleets/999999999999999' });

    expect(response.statusCode).toBe(404);
    expect(response.json<ErrorBody>().error.code).toBe('NOT_FOUND');
  });

  it('rejects an unauthenticated transaction-build request', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/register-fleet',
      payload: { ownerAddress: 'G'.padEnd(56, 'A'), treasuryAddress: 'G'.padEnd(56, 'B') },
    });

    expect(response.statusCode).toBe(401);
  });

  it('rejects an unauthenticated add-driver-to-fleet request before body validation', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/add-driver-to-fleet',
      payload: {},
    });

    expect(response.statusCode).toBe(401);
  });

  // docs/API_REFERENCE.md: with FLEET_MANAGEMENT_CONTRACT_ID unset (its
  // .env.example default, and the default in this test process), the build
  // endpoints must return 502 BLOCKCHAIN_ERROR naming the missing variable —
  // the createUnconfiguredContractClient() fallback in ../index.ts — rather
  // than a generic failure. Fails if that fallback wiring is removed.
  it('returns 502 BLOCKCHAIN_ERROR from a build endpoint when the contract id is unconfigured', async () => {
    const token = signAccessToken({ sub: randomUUID(), role: 'ADMIN' });

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions/build/register-fleet',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        ownerAddress: Keypair.random().publicKey(),
        treasuryAddress: Keypair.random().publicKey(),
      },
    });

    expect(response.statusCode).toBe(502);
    const body = response.json<ErrorBody>();
    expect(body.error.code).toBe('BLOCKCHAIN_ERROR');
    expect(body.error.message).toContain('FLEET_MANAGEMENT_CONTRACT_ID');
  });
});
