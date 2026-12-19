import type { NotificationChannel, NotificationRepository } from '../domain/index.js';

export interface GetOldestPendingNotificationsDeps {
  notificationRepository: NotificationRepository;
}

export interface GetOldestPendingNotificationsInput {
  userId: string;
}

export interface OldestPendingNotificationEntry {
  channel: NotificationChannel;
  /** Creation time of the oldest PENDING row on this channel, or `null` when
   * the channel has no PENDING rows. */
  oldestPendingCreatedAt: Date | null;
  /** Whole seconds elapsed since `oldestPendingCreatedAt`, or `null` when
   * the channel has no PENDING rows. */
  ageSeconds: number | null;
}

export interface GetOldestPendingNotificationsResult {
  /** Exactly one entry per channel, in a fixed order, so an empty channel is
   * reported explicitly rather than omitted. */
  channels: OldestPendingNotificationEntry[];
}

// Record keys are checked against the Prisma enum at compile time, so adding
// a channel forces this list to be updated.
const CHANNEL_KEYS: Record<NotificationChannel, true> = { EMAIL: true, SMS: true, PUSH: true };
const CHANNELS = Object.keys(CHANNEL_KEYS) as NotificationChannel[];

/**
 * Reports, per notification channel, when the user's oldest still-PENDING
 * notification was created and how long it has been waiting. Used for queue
 * triage: a small backlog can still hide an item that has been queued for hours.
 *
 * Always scoped to the requesting user — `interface/routes.ts` passes
 * `request.user.id`, never a caller-supplied id.
 */
export function createGetOldestPendingNotificationsUseCase(
  deps: GetOldestPendingNotificationsDeps,
) {
  return async function getOldestPendingNotifications(
    input: GetOldestPendingNotificationsInput,
  ): Promise<GetOldestPendingNotificationsResult> {
    const oldest = await deps.notificationRepository.findOldestPendingByChannel(input.userId);
    const now = Date.now();
    const byChannel = new Map(oldest.map((entry) => [entry.channel, entry.createdAt]));

    return {
      channels: CHANNELS.map((channel) => {
        const createdAt = byChannel.get(channel);
        if (!createdAt) {
          return { channel, oldestPendingCreatedAt: null, ageSeconds: null };
        }
        return {
          channel,
          oldestPendingCreatedAt: createdAt,
          ageSeconds: Math.max(0, Math.floor((now - createdAt.getTime()) / 1000)),
        };
      }),
    };
  };
}
