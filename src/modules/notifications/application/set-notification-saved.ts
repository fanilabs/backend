import type { Notification, NotificationRepository } from '../domain/index.js';
import { ForbiddenNotificationAccessError, NotificationNotFoundError } from '../domain/index.js';

export interface SetNotificationSavedDeps {
  notificationRepository: NotificationRepository;
}

export interface SetNotificationSavedInput {
  userId: string;
  notificationId: string;
  saved: boolean;
}

/**
 * Builds the use case that sets or clears the recipient-owned saved flag on
 * one of the user's notifications. Only `saved` is written: read state
 * (`readAt`) and delivery state (`status`) are left exactly as they were.
 *
 * @param deps - Injected dependencies for the use case.
 * @returns An async `setNotificationSaved` function resolving to the updated notification.
 * @throws {NotificationNotFoundError} If no notification exists for the requested id.
 * @throws {ForbiddenNotificationAccessError} If the notification belongs to another user.
 */
export function createSetNotificationSavedUseCase(deps: SetNotificationSavedDeps) {
  return async function setNotificationSaved(
    input: SetNotificationSavedInput,
  ): Promise<Notification> {
    const notification = await deps.notificationRepository.findById(input.notificationId);
    if (!notification) throw new NotificationNotFoundError();
    if (notification.userId !== input.userId) throw new ForbiddenNotificationAccessError();
    return deps.notificationRepository.setSaved(input.notificationId, input.saved);
  };
}
