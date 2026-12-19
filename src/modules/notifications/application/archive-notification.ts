import type { Notification, NotificationRepository } from '../domain/index.js';
import { ForbiddenNotificationAccessError, NotificationNotFoundError } from '../domain/index.js';

export interface ArchiveNotificationDeps {
  notificationRepository: NotificationRepository;
}

export interface ArchiveNotificationInput {
  userId: string;
  notificationId: string;
}

/**
 * Builds the use case that archives one of a user's notifications.
 *
 * Idempotent: archiving an already-archived notification returns it unchanged,
 * keeping the original `archivedAt`. Scoped to the recipient, matching
 * `getNotification`: unknown ids throw `NotificationNotFoundError` and ids
 * owned by another user throw `ForbiddenNotificationAccessError`.
 *
 * @param deps - Injected dependencies for the use case.
 * @returns An async `archiveNotification` function that resolves to the archived notification.
 */
export function createArchiveNotificationUseCase(deps: ArchiveNotificationDeps) {
  return async function archiveNotification(
    input: ArchiveNotificationInput,
  ): Promise<Notification> {
    const notification = await deps.notificationRepository.findById(input.notificationId);
    if (!notification) throw new NotificationNotFoundError();
    if (notification.userId !== input.userId) throw new ForbiddenNotificationAccessError();
    if (notification.archivedAt !== null) return notification;

    const archived = await deps.notificationRepository.archive(
      input.userId,
      input.notificationId,
      new Date(),
    );
    if (!archived) throw new NotificationNotFoundError();
    return archived;
  };
}
