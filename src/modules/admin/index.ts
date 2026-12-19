import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { createCountAuditActionsByDayUseCase } from './application/count-audit-actions-by-day.js';
import { createPrismaAuditActivityByDayReader } from './infrastructure/index.js';
import { createAdminRoutes } from './interface/routes.js';

export function createAdminModule(prisma: PrismaClient): FastifyPluginAsyncZod {
  const useCases = {
    countAuditActionsByDay: createCountAuditActionsByDayUseCase({
      auditActivityReader: createPrismaAuditActivityByDayReader(prisma),
    }),
  };

  return createAdminRoutes(useCases);
}
