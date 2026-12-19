import type { NotificationDailyCount, NotificationRepository } from '../domain/index.js';

export interface GetNotificationActivityDeps {
  notificationRepository: NotificationRepository;
}

export interface GetNotificationActivityInput {
  userId: string;
  /** Inclusive first UTC day, `YYYY-MM-DD`. */
  from: string;
  /** Inclusive last UTC day, `YYYY-MM-DD`. */
  to: string;
}

export interface GetNotificationActivityResult {
  /** One entry per UTC day in `[from, to]`, oldest first. Days with no
   * notifications appear with `count: 0`. */
  days: NotificationDailyCount[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Builds the use case that returns the requesting user's notification counts
 * per UTC calendar day over an inclusive, bounded interval.
 *
 * Input validity (format, `from <= to`, maximum span) is enforced by the route
 * schema in `interface/schemas.ts`; this use case assumes valid bounds.
 *
 * @param deps - Injected dependencies for the use case.
 * @returns An async `getNotificationActivity` function.
 */
export function createGetNotificationActivityUseCase(deps: GetNotificationActivityDeps) {
  return async function getNotificationActivity(
    input: GetNotificationActivityInput,
  ): Promise<GetNotificationActivityResult> {
    const fromMs = Date.parse(`${input.from}T00:00:00.000Z`);
    const toMs = Date.parse(`${input.to}T00:00:00.000Z`);

    // Repository range is half-open, so the end bound is the day after `to`.
    const counts = await deps.notificationRepository.countByDayForUser(input.userId, {
      from: new Date(fromMs),
      to: new Date(toMs + DAY_MS),
    });
    const countByDate = new Map(counts.map((row) => [row.date, row.count]));

    const days: NotificationDailyCount[] = [];
    for (let ms = fromMs; ms <= toMs; ms += DAY_MS) {
      const date = new Date(ms).toISOString().slice(0, 10);
      days.push({ date, count: countByDate.get(date) ?? 0 });
    }

    return { days };
  };
}
