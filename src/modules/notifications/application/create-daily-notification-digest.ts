import { ForbiddenError, ValidationError } from '../../../shared/errors/app-error.js';
import type {
  ClaimDailyDigestResult,
  NotificationDigestRepository,
  NotificationDigestSubscriptionRepository,
} from '../domain/index.js';

export interface CreateDailyNotificationDigestDeps {
  notificationDigestRepository: NotificationDigestRepository;
  notificationDigestSubscriptionRepository: NotificationDigestSubscriptionRepository;
}

export interface CreateDailyNotificationDigestInput {
  userId: string;
  /** Midnight UTC of the completed day to batch. */
  digestDate: Date;
}

export type CreateDailyNotificationDigestResult = ClaimDailyDigestResult;

/**
 * Builds the requesting user's digest for one completed UTC day (the daily
 * summary described in the #809 issue). Only opted-in users may request a
 * digest, and only for a day that has already ended — a digest for today or a
 * future day would be built before its events exist.
 *
 * Idempotent: the batch is claimed by `NotificationDigestRepository`, which
 * creates it and attaches the day's events in one transaction. A retry or a
 * repeat request returns the existing batch with `created: false` and attaches
 * nothing, so the same day's events are never batched twice.
 */
export function createCreateDailyNotificationDigestUseCase(
  deps: CreateDailyNotificationDigestDeps,
) {
  return async function createDailyNotificationDigest(
    input: CreateDailyNotificationDigestInput,
  ): Promise<CreateDailyNotificationDigestResult> {
    const startOfTodayUtc = new Date();
    startOfTodayUtc.setUTCHours(0, 0, 0, 0);
    if (input.digestDate.getTime() >= startOfTodayUtc.getTime()) {
      throw new ValidationError('Digest date must be a completed UTC day (before today)');
    }

    const enabled = await deps.notificationDigestSubscriptionRepository.isEnabled(input.userId);
    if (!enabled) {
      throw new ForbiddenError('Daily notification digest is not enabled for this account');
    }

    return deps.notificationDigestRepository.claimDailyBatch({
      userId: input.userId,
      digestDate: input.digestDate,
    });
  };
}
