import type { AuditActivityByDayReader } from '../domain/ports.js';

export interface CountAuditActionsByDayDeps {
  auditActivityReader: AuditActivityByDayReader;
}

export interface CountAuditActionsByDayInput {
  /** Inclusive UTC midnight at the start of the first reported day. */
  from: Date;
  /** Exclusive UTC midnight; must be after `from`, both on day boundaries. */
  to: Date;
}

export interface AuditActionDayCount {
  /** UTC calendar day, `YYYY-MM-DD`. */
  day: string;
  count: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Creates the use case that counts audited actions per UTC day over a
 * bounded window. Every day in `[from, to)` appears in the result, including
 * days with zero actions, oldest first.
 *
 * @param deps - Dependencies required by the use case.
 * @param deps.auditActivityReader - Reader that groups audit-log rows by UTC day.
 * @returns An async function resolving with one `{ day, count }` entry per UTC day.
 */
export function createCountAuditActionsByDayUseCase(deps: CountAuditActionsByDayDeps) {
  return async function countAuditActionsByDay(
    input: CountAuditActionsByDayInput,
  ): Promise<AuditActionDayCount[]> {
    const { from, to } = input;
    const rows = await deps.auditActivityReader.countByUtcDay({ from, to });
    const countByDay = new Map(rows.map((row) => [row.day, row.count]));

    const days: AuditActionDayCount[] = [];
    for (let time = from.getTime(); time < to.getTime(); time += DAY_MS) {
      const day = new Date(time).toISOString().slice(0, 10);
      days.push({ day, count: countByDay.get(day) ?? 0 });
    }
    return days;
  };
}
