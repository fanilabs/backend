import type {
  NotificationChannel,
  NotificationDeliveryStatsReader,
  NotificationStatus,
} from '../domain/index.js';

export interface GetNotificationDeliveryStatsDeps {
  notificationDeliveryStatsReader: NotificationDeliveryStatsReader;
}

export interface NotificationChannelDeliveryStats {
  channel: NotificationChannel;
  /** Rows not yet terminal (`PENDING`). Kept apart from `failed`. */
  pending: number;
  sent: number;
  failed: number;
  /** `pending + sent + failed`. */
  total: number;
  /** `sent / total`, or `null` when the channel has no rows. */
  sentFraction: number | null;
}

const CHANNELS: NotificationChannel[] = ['EMAIL', 'SMS', 'PUSH'];

/**
 * Builds the use case that reports delivery status counts and the sent
 * fraction for each notification channel, across all users. Every channel
 * is returned even when it has no rows, so operators get a stable shape.
 *
 * @param deps - Injected dependencies for the use case.
 * @returns An async `getNotificationDeliveryStats` function.
 */
export function createGetNotificationDeliveryStatsUseCase(
  deps: GetNotificationDeliveryStatsDeps,
) {
  return async function getNotificationDeliveryStats(): Promise<
    NotificationChannelDeliveryStats[]
  > {
    const rows = await deps.notificationDeliveryStatsReader.countByChannelAndStatus();

    return CHANNELS.map((channel) => {
      const countFor = (status: NotificationStatus): number =>
        rows
          .filter((row) => row.channel === channel && row.status === status)
          .reduce((sum, row) => sum + row.count, 0);

      const pending = countFor('PENDING');
      const sent = countFor('SENT');
      const failed = countFor('FAILED');
      const total = pending + sent + failed;

      return {
        channel,
        pending,
        sent,
        failed,
        total,
        sentFraction: total === 0 ? null : sent / total,
      };
    });
  };
}
