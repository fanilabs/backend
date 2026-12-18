import type { PrismaClient } from '@prisma/client';
import type { LoginLinkTokenRepository } from '../domain/index.js';

/**
 * Real LoginLinkTokenRepository backed by Prisma. `consume` is a single
 * conditional UPDATE (`consumed_at IS NULL AND expires_at > now`), so only one
 * of several concurrent redemptions of the same link can succeed.
 */
export function createPrismaLoginLinkTokenRepository(
  prisma: PrismaClient,
): LoginLinkTokenRepository {
  return {
    async create(input) {
      await prisma.loginLinkToken.create({
        data: { userId: input.userId, tokenHash: input.tokenHash, expiresAt: input.expiresAt },
      });
    },
    async consume(tokenHash, now) {
      const { count } = await prisma.loginLinkToken.updateMany({
        where: { tokenHash, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (count === 0) {
        return null;
      }
      const record = await prisma.loginLinkToken.findUnique({ where: { tokenHash } });
      return record?.userId ?? null;
    },
  };
}
