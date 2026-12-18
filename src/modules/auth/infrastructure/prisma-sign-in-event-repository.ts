import type { PrismaClient } from '@prisma/client';
import type { SignInEventRepository } from '../domain/index.js';

/** Most recent sign-in events kept per user. Reads in the users module must not exceed this. */
export const SIGN_IN_EVENT_RETENTION = 20;

export function createPrismaSignInEventRepository(prisma: PrismaClient): SignInEventRepository {
  return {
    async record(input) {
      await prisma.$transaction(async (tx) => {
        await tx.signInEvent.create({ data: { userId: input.userId } });

        const stale = await tx.signInEvent.findMany({
          where: { userId: input.userId },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: SIGN_IN_EVENT_RETENTION,
          select: { id: true },
        });
        if (stale.length > 0) {
          await tx.signInEvent.deleteMany({
            where: { id: { in: stale.map((event) => event.id) } },
          });
        }
      });
    },
  };
}
