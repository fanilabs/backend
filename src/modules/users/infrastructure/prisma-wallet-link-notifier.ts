import type { PrismaClient } from '@prisma/client';
import type { WalletLinkNotifier } from '../domain/index.js';
import type { NotificationJobScheduler } from '../../notifications/domain/index.js';

/** Notification `type` for the account security notice sent when a wallet is linked. */
export const WALLET_LINKED_NOTIFICATION_TYPE = 'account.wallet_linked';

/**
 * Writes a `notifications` row through the shared table, then enqueues its
 * delivery job — the same row-then-job path `dispatchNotificationsFromEvent`
 * uses, so the email is sent by the existing notifications worker. Security
 * notices are not gated by `notification_preferences`: users cannot opt out
 * of being told a new address was linked to their account.
 */
export function createPrismaWalletLinkNotifier(
  prisma: PrismaClient,
  jobScheduler: NotificationJobScheduler,
): WalletLinkNotifier {
  return {
    async notifyWalletLinked({ userId, address, linkedAt }) {
      const notification = await prisma.notification.create({
        data: {
          userId,
          channel: 'EMAIL',
          type: WALLET_LINKED_NOTIFICATION_TYPE,
          payload: { address, linkedAt: linkedAt.toISOString() },
        },
      });
      await jobScheduler.enqueueDelivery(notification.id);
    },
  };
}
