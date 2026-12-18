import type { PrismaClient } from '@prisma/client';
import type { RecoveryCodeRepository } from '../domain/index.js';

/**
 * Real RecoveryCodeRepository implementation of the `auth` domain port,
 * backed by Prisma. `consume` is a single conditional UPDATE, so two
 * concurrent redemptions of the same code cannot both succeed.
 */
export function createPrismaRecoveryCodeRepository(prisma: PrismaClient): RecoveryCodeRepository {
  return {
    async replaceAllForUser(userId, codeHashes) {
      await prisma.$transaction([
        prisma.recoveryCode.deleteMany({ where: { userId } }),
        prisma.recoveryCode.createMany({
          data: codeHashes.map((codeHash) => ({ userId, codeHash })),
        }),
      ]);
    },
    async consume(userId, codeHash) {
      const result = await prisma.recoveryCode.updateMany({
        where: { userId, codeHash, usedAt: null },
        data: { usedAt: new Date() },
      });
      return result.count === 1;
    },
  };
}
