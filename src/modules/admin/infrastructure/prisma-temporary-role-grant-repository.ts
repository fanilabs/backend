import type { Prisma, TemporaryRoleGrant as PrismaTemporaryRoleGrant } from '@prisma/client';
import type { TemporaryRoleGrant, TemporaryRoleGrantRepository } from '../domain/index.js';

function toDomain(record: PrismaTemporaryRoleGrant): TemporaryRoleGrant {
  return {
    id: record.id,
    userId: record.userId,
    role: record.role,
    fallbackRole: record.fallbackRole,
    expiresAt: record.expiresAt,
    status: record.status,
    createdAt: record.createdAt,
    endedAt: record.endedAt,
  };
}

/** Takes a `Prisma.TransactionClient` so it runs inside `AdminUnitOfWork`
 * (or on the root client for the expiry scan) — same pattern as the other
 * admin adapters. */
export function createPrismaTemporaryRoleGrantRepository(
  prisma: Prisma.TransactionClient,
): TemporaryRoleGrantRepository {
  return {
    async create(input) {
      const record = await prisma.temporaryRoleGrant.create({
        data: {
          userId: input.userId,
          role: input.role,
          fallbackRole: input.fallbackRole,
          expiresAt: input.expiresAt,
        },
      });
      return toDomain(record);
    },

    async supersedeActiveForUser(userId, endedAt) {
      await prisma.temporaryRoleGrant.updateMany({
        where: { userId, status: 'ACTIVE' },
        data: { status: 'SUPERSEDED', endedAt },
      });
    },

    async findDueActive(now, limit) {
      const records = await prisma.temporaryRoleGrant.findMany({
        where: { status: 'ACTIVE', expiresAt: { lte: now } },
        orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
        take: limit,
      });
      return records.map(toDomain);
    },

    async endGrant(grantId, status, endedAt) {
      // Conditional on ACTIVE so two writers racing to end the same grant
      // can't both win — only the one that flips the row gets `count === 1`.
      const result = await prisma.temporaryRoleGrant.updateMany({
        where: { id: grantId, status: 'ACTIVE' },
        data: { status, endedAt },
      });
      return result.count === 1;
    },
  };
}
