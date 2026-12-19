import type { AuditLog as PrismaAuditLog, Prisma } from '@prisma/client';
import type { AuditLogEntry, AuditLogRepository } from '../domain/index.js';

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

export function createPrismaAuditLogRepository(
  prisma: Prisma.TransactionClient,
): AuditLogRepository {
  return {
    async record(input) {
      await prisma.auditLog.create({
        data: {
          actorId: input.actorId,
          actorLabel: input.actorLabel,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId,
          ...(input.metadata !== undefined && {
            metadata: input.metadata as Prisma.InputJsonValue,
          }),
        },
      });
    },

    async list(filter) {
      const where: Record<string, unknown> = {};
      if (filter.actorId) where.actorId = filter.actorId;
      if (filter.action) where.action = filter.action;
      if (filter.entityType) where.entityType = filter.entityType;
      if (filter.entityId) where.entityId = filter.entityId;

      const records = await prisma.auditLog.findMany({
        ...(filter.before && { cursor: { id: filter.before }, skip: 1 }),
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: filter.limit,
      });
      return records.map(toDomain);
    },

    async count(filter) {
      const where: Record<string, unknown> = {};
      if (filter.actorId) where.actorId = filter.actorId;
      if (filter.action) where.action = filter.action;
      if (filter.entityType) where.entityType = filter.entityType;
      if (filter.entityId) where.entityId = filter.entityId;
      return prisma.auditLog.count({ where });
    },

    async groupUnlinkedByActorLabel(limit) {
      // `actorId: null` is an explicit IS NULL filter, so rows that still
      // reference a user never fall into a group here.
      const grouped = await prisma.auditLog.groupBy({
        by: ['actorLabel'],
        where: { actorId: null },
        _count: { _all: true },
        orderBy: [{ _count: { _all: 'desc' } }, { actorLabel: 'asc' }],
        take: limit,
      });
      return grouped.map((row) => ({ actorLabel: row.actorLabel, count: row._count._all }));
    },
  };
}
