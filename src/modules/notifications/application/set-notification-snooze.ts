import { InvalidNotificationSnoozeError } from '../domain/index.js';
import type { NotificationSnoozeRepository } from '../domain/index.js';

export interface SetNotificationSnoozeDeps {
  notificationSnoozeRepository: NotificationSnoozeRepository;
}

export interface SetNotificationSnoozeInput {
  userId: string;
  /** Absolute expiry. Must be strictly in the future. */
  until: Date;
}

export interface SetNotificationSnoozeResult {
  snoozedUntil: Date;
}

/**
 * Suppresses outbound notification creation for the requesting user until
 * an absolute expiry (#808). Replaces any existing snooze. Does not touch
 * `NotificationPreference` rows: once `until` passes, dispatch resumes with
 * the user's existing event preferences unchanged.
 *
 * Always scoped to `input.userId` — `routes.ts` passes `request.user.id`.
 *
 * Rejects an expiry that is not in the future, so a client cannot store a
 * snooze that is already over.
 */
export function createSetNotificationSnoozeUseCase(deps: SetNotificationSnoozeDeps) {
  return async function setNotificationSnooze(
    input: SetNotificationSnoozeInput,
  ): Promise<SetNotificationSnoozeResult> {
    if (input.until.getTime() <= Date.now()) {
      throw new InvalidNotificationSnoozeError();
    }
    const snoozedUntil = await deps.notificationSnoozeRepository.upsert(
      input.userId,
      input.until,
    );
    return { snoozedUntil };
  };
}
