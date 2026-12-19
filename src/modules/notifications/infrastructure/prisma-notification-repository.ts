import type { Notification as PrismaNotification, Prisma, PrismaClient } from '@prisma/client';
import type {
  Notification,
  NotificationDailyCount,
  NotificationRepository,
} from '../domain/index.js';

export function toDomain(record: PrismaNotification): Notification {
  return {
    id: record.id,
    userId: record.userId,
    channel: record.channel,
    type: record.type,
    payload: record.payload as Record<string, unknown>,
    status: record.status,
    readAt: record.readAt,
    archivedAt: record.archivedAt,
    sentAt: record.sentAt,
    failureReason: record.failureReason,
    attempts: record.attempts,
    createdAt: record.createdAt,
  };
}

export function createPrismaNotificationRepository(prisma: PrismaClient): NotificationRepository {
  return {
    async create(input) {
      const created = await prisma.notification.create({
        data: {
          userId: input.userId,
          channel: input.channel,
          type: input.type,
          payload: input.payload as Prisma.InputJsonValue,
        },
      });
      return toDomain(created);
    },

    async findById(id) {
      const record = await prisma.notification.findUnique({ where: { id } });
      return record ? toDomain(record) : null;
    },

    async listByUserId(userId, filter) {
      // Issue #695: composite (createdAt DESC, id DESC) keyset cursor so
      // timestamp ties never cause rows to be skipped at a page boundary.
      // The predicate mirrors the Prisma cursor syntax: rows are "before"
      // the cursor when they sort lower under (createdAt DESC, id DESC),
      // i.e. createdAt < cursor.createdAt OR
      //      (createdAt = cursor.createdAt AND id < cursor.id).
      const cursorWhere: Prisma.NotificationWhereInput | undefined = filter.cursor
        ? {
            OR: [
              { createdAt: { lt: filter.cursor.createdAt } },
              {
                createdAt: { equals: filter.cursor.createdAt },
                id: { lt: filter.cursor.id },
              },
            ],
          }
        : undefined;

      const records = await prisma.notification.findMany({
        where: {
          userId,
          // Archived rows are hidden from the inbox; they stay reachable by id.
          archivedAt: null,
          ...(filter.status && { status: filter.status }),
          ...(filter.unread === true && { readAt: null }),
          ...(filter.unread === false && { readAt: { not: null } }),
          ...(filter.channel !== undefined && { channel: filter.channel }),
          ...cursorWhere,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: filter.limit,
      });
      return records.map(toDomain);
    },

    async findOldestPendingByChannel(userId) {
      // Served by the (userId, status, createdAt DESC) index (#367).
      const groups = await prisma.notification.groupBy({
        by: ['channel'],
        where: { userId, status: 'PENDING' },
        _min: { createdAt: true },
      });
      return groups.flatMap((group) =>
        group._min.createdAt ? [{ channel: group.channel, createdAt: group._min.createdAt }] : [],
      );
    },

    async countByDayForUser(userId, range) {
      // `created_at` is TIMESTAMP(3) holding UTC wall-clock values. The bounds
      // are ISO strings cast to `timestamp` (not `timestamptz`): Postgres drops
      // the literal's `Z` suffix, so no session time zone is applied.
      return prisma.$queryRaw<NotificationDailyCount[]>`
        SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS "date",
               count(*)::int AS "count"
        FROM notifications
        WHERE user_id = ${userId}
          AND created_at >= ${range.from.toISOString()}::timestamp
          AND created_at < ${range.to.toISOString()}::timestamp
        GROUP BY 1
        ORDER BY 1
      `;
    },

    async markAllRead(userId) {
      const result = await prisma.notification.updateMany({
        where: { userId, readAt: null },
        data: { readAt: new Date() },
      });
      return result.count;
    },

    async archive(userId, id, archivedAt) {
      // `archivedAt: null` in the filter makes a repeat call a no-op, so the
      // original archive timestamp is never overwritten.
      await prisma.notification.updateMany({
        where: { id, userId, archivedAt: null },
        data: { archivedAt },
      });
      const record = await prisma.notification.findFirst({ where: { id, userId } });
      return record ? toDomain(record) : null;
    },

    async markSent(id, sentAt) {
      await prisma.notification.update({ where: { id }, data: { status: 'SENT', sentAt } });
    },

    async markFailed(id, reason) {
      await prisma.notification.update({
        where: { id },
        data: { status: 'FAILED', failureReason: reason ?? null, attempts: { increment: 1 } },
      });
    },

    async countByAttemptsAndStatus(userId, filter) {
      const grouped = await prisma.notification.groupBy({
        by: ['attempts', 'status'],
        where: {
          userId,
          ...(filter.channel !== undefined && { channel: filter.channel }),
        },
        _count: { _all: true },
        orderBy: [{ attempts: 'asc' }, { status: 'asc' }],
      });
      return grouped.map((row) => ({
        attempts: row.attempts,
        status: row.status,
        count: row._count._all,
      }));
    },
  };
}
