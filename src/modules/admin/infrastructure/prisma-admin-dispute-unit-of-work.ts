import type { PrismaClient } from '@prisma/client';
import type { AdminDisputeUnitOfWork } from '../domain/index.js';
import { createPrismaAuditLogRepository } from './prisma-audit-log-repository.js';
import { createPrismaDisputeReviewDeadlineRepository } from './prisma-dispute-review-deadline-repository.js';
import { createPrismaUserRoleRepository } from './prisma-user-role-repository.js';

/**
 * Real `AdminDisputeUnitOfWork`: Prisma's interactive `$transaction`, with
 * adapters bound to the transaction client. The deadline write and its
 * audit-log insert commit or roll back together (#276).
 */
export function createPrismaAdminDisputeUnitOfWork(prisma: PrismaClient): AdminDisputeUnitOfWork {
  return {
    async run(work) {
      return prisma.$transaction(async (tx) =>
        work({
          disputeReviewDeadlineRepository: createPrismaDisputeReviewDeadlineRepository(tx),
          userRoleRepository: createPrismaUserRoleRepository(tx),
          auditLogRepository: createPrismaAuditLogRepository(tx),
        }),
      );
    },
  };
}
