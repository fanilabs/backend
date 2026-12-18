import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { PrismaClient } from '@prisma/client';
import type { Worker } from 'bullmq';
import {
  createExpireTemporaryRolesUseCase,
  createGrantTemporaryRoleUseCase,
  createListAuditLogUseCase,
  createListOpenDisputesUseCase,
  createUpdateUserRoleUseCase,
} from './application/index.js';
import {
  createPrismaAdminUnitOfWork,
  createPrismaAuditLogRepository,
  createPrismaDisputeReviewReader,
  createTemporaryRoleExpiryWorker,
  scheduleTemporaryRoleExpiry,
} from './infrastructure/index.js';
import { createAdminRoutes } from './interface/routes.js';
import { invalidateAuthContext } from '../../shared/cache/index.js';

/** Authorization cache eviction (#369), shared by every role-changing use case. */
const authCacheInvalidator = { invalidateUser: invalidateAuthContext };

/** Called once at worker-process startup — see src/workers/index.ts. */
export async function scheduleAdminTemporaryRoleExpiry(): Promise<void> {
  await scheduleTemporaryRoleExpiry();
}

/** Called once at worker-process startup to create the BullMQ Worker that
 * reverts expired temporary roles — see src/workers/index.ts. */
export function createAdminTemporaryRoleExpiryBackgroundWorker(prisma: PrismaClient): Worker {
  const expireTemporaryRoles = createExpireTemporaryRolesUseCase({
    unitOfWork: createPrismaAdminUnitOfWork(prisma),
    authCacheInvalidator,
  });
  return createTemporaryRoleExpiryWorker(expireTemporaryRoles);
}

/** No blockchain-event subscription, unlike most other modules — `admin`
 * is thin orchestration over other modules' already-synced read models
 * plus its own off-chain-only role/audit-log state, not something the
 * chain has an event for. Nothing for `src/workers/index.ts` to wire. */
export function createAdminModule(prisma: PrismaClient): FastifyPluginAsyncZod {
  const disputeReviewReader = createPrismaDisputeReviewReader(prisma);
  const auditLogRepository = createPrismaAuditLogRepository(prisma);
  const unitOfWork = createPrismaAdminUnitOfWork(prisma);

  const useCases = {
    listOpenDisputes: createListOpenDisputesUseCase({ disputeReviewReader }),
    updateUserRole: createUpdateUserRoleUseCase({
      unitOfWork,
      // #369: role changes must evict the shared auth guard's cached
      // `{ role, tokenVersion }` entry right after commit, or a demoted
      // user's stale token keeps passing the guard's check until the cache
      // TTL expires. `invalidateAuthContext` never throws (it logs and
      // degrades to the TTL bound), so this can't fail a committed change.
      authCacheInvalidator,
    }),
    grantTemporaryRole: createGrantTemporaryRoleUseCase({ unitOfWork, authCacheInvalidator }),
    listAuditLog: createListAuditLogUseCase({ auditLogRepository }),
  };

  return createAdminRoutes(useCases);
}
