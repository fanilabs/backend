import type { AuditLog as PrismaAuditLog, Prisma } from '@prisma/client';
import type { AuditLogEntry } from '../domain/index.js';
import type { EntityAuditTrailReader } from '../application/list-entity-audit-trail.js';

function toDomain(record: PrismaAuditLog): AuditLogEntry {
  return {
    id: record.id,
    actorId: record.actorId,
    actorLabel: record.actorLabel,
    action: record.action,
    entityType: record.entityType,
    entityId: record.entityId,
    metadata: (record.metadata as Record<string, unknown> | null) ?? null,
    createdAt: record.createdAt,
  };
}

export function createPrismaEntityAuditTrailReader(
  prisma: Prisma.TransactionClient,
): EntityAuditTrailReader {
  return {
    async listByEntity(entityType, entityId) {
      // Served by the `[entityType, entityId]` index; both keys are exact
      // matches so identical IDs under different entity types never mix.
      const records = await prisma.auditLog.findMany({
        where: { entityType, entityId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      return records.map(toDomain);
    },
  };
}
