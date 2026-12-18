import type {
  Notification as PrismaNotification,
  NotificationDigest as PrismaDigest,
  PrismaClient,
} from '@prisma/client';
import type {
  ClaimDailyDigestInput,
  ClaimDailyDigestResult,
  NotificationDigest,
  NotificationDigestRepository,
} from '../domain/index.js';
import { toDomain as toNotificationDomain } from './prisma-notification-repository.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const includeNotifications = {
  notifications: { orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }] },
};

function toDomain(
  record: PrismaDigest & { notifications: PrismaNotification[] },
): NotificationDigest {
  return {
    id: record.id,
    userId: record.userId,
    digestDate: record.digestDate,
    createdAt: record.createdAt,
    notifications: record.notifications.map(toNotificationDomain),
  };
}

/** Prisma's unique-constraint violation (P2002) — another request claimed this batch first. */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002'
  );
}

export function createPrismaNotificationDigestRepository(
  prisma: PrismaClient,
): NotificationDigestRepository {
  return {
    async claimDailyBatch({
      userId,
      digestDate,
    }: ClaimDailyDigestInput): Promise<ClaimDailyDigestResult> {
      const dayEnd = new Date(digestDate.getTime() + DAY_MS);
      try {
        const record = await prisma.$transaction(async (tx) => {
          const batch = await tx.notificationDigest.create({
            data: { userId, digestDate },
          });
          await tx.notification.updateMany({
            where: {
              userId,
              digestId: null,
              createdAt: { gte: digestDate, lt: dayEnd },
            },
            data: { digestId: batch.id },
          });
          return tx.notificationDigest.findUniqueOrThrow({
            where: { id: batch.id },
            include: includeNotifications,
          });
        });
        return { digest: toDomain(record), created: true };
      } catch (error: unknown) {
        // The batch row is created and filled in one transaction, so a
        // conflicting insert means the batch already exists (committed by the
        // other request). Return it as-is and attach nothing.
        if (!isUniqueViolation(error)) throw error;
        const existing = await prisma.notificationDigest.findUniqueOrThrow({
          where: { userId_digestDate: { userId, digestDate } },
          include: includeNotifications,
        });
        return { digest: toDomain(existing), created: false };
      }
    },
  };
}
