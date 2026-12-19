import type {
  NotificationDigestSubscription,
  NotificationDigestSubscriptionRepository,
} from '../domain/index.js';

export interface SetNotificationDigestSubscriptionDeps {
  notificationDigestSubscriptionRepository: NotificationDigestSubscriptionRepository;
}

export interface SetNotificationDigestSubscriptionInput {
  userId: string;
  enabled: boolean;
}

/**
 * Opts the requesting user in to (or out of) the daily notification digest.
 * Always scoped to `input.userId` — `routes.ts` passes `request.user.id`.
 */
export function createSetNotificationDigestSubscriptionUseCase(
  deps: SetNotificationDigestSubscriptionDeps,
) {
  return async function setNotificationDigestSubscription(
    input: SetNotificationDigestSubscriptionInput,
  ): Promise<NotificationDigestSubscription> {
    return deps.notificationDigestSubscriptionRepository.setEnabled(input.userId, input.enabled);
  };
}
