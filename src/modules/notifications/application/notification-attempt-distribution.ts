import type {
  NotificationAttemptGroup,
  NotificationChannel,
  NotificationRepository,
} from '../domain/index.js';

export interface NotificationAttemptDistributionDeps {
  notificationRepository: NotificationRepository;
}

export interface NotificationAttemptDistributionInput {
  userId: string;
  /** When supplied, only notifications from this channel are counted. */
  channel?: NotificationChannel;
}

/**
 * Builds the use case that counts the requesting user's notifications by
 * `(attempts, status)`, so repeated retries stay visible even when a row's
 * final status is `SENT`. Zero-attempt rows form their own group.
 *
 * @param deps - Injected dependencies for the use case.
 * @returns An async `getNotificationAttemptDistribution` function.
 */
export function createNotificationAttemptDistributionUseCase(
  deps: NotificationAttemptDistributionDeps,
) {
  return async function getNotificationAttemptDistribution(
    input: NotificationAttemptDistributionInput,
  ): Promise<NotificationAttemptGroup[]> {
    return deps.notificationRepository.countByAttemptsAndStatus(input.userId, {
      ...(input.channel !== undefined && { channel: input.channel }),
    });
  };
}
