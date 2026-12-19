import type { NotificationEventType, NotificationPreferenceRepository } from '../domain/index.js';

export interface PreviewNotificationPreferenceDeps {
  notificationPreferenceRepository: NotificationPreferenceRepository;
}

export interface PreviewNotificationPreferenceInput {
  userId: string;
  eventType: NotificationEventType;
}

export interface PreviewNotificationPreferenceResult {
  eventType: NotificationEventType;
  enabled: boolean;
}

/**
 * Reports whether the requesting user would receive a notification for
 * `eventType` if that event happened now, without creating a row or
 * scheduling delivery (#811).
 *
 * Uses the same `isDisabled` check `dispatchNotificationsFromEvent` applies
 * before creating a notification, so preview and dispatch agree by
 * construction. Absent preference rows mean enabled.
 *
 * Always scoped to `input.userId` — `routes.ts` passes `request.user.id`
 * directly.
 */
export function createPreviewNotificationPreferenceUseCase(
  deps: PreviewNotificationPreferenceDeps,
) {
  return async function previewNotificationPreference(
    input: PreviewNotificationPreferenceInput,
  ): Promise<PreviewNotificationPreferenceResult> {
    const disabled = await deps.notificationPreferenceRepository.isDisabled(
      input.userId,
      input.eventType,
    );
    return { eventType: input.eventType, enabled: !disabled };
  };
}
