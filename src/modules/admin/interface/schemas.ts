import { z } from 'zod';

const DAY_MS = 24 * 60 * 60 * 1000;
export const AUDIT_ACTIVITY_MAX_WINDOW_DAYS = 90;

/** `YYYY-MM-DD` that is a real calendar date (rejects e.g. `2026-02-30`). */
const utcDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a YYYY-MM-DD date')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, 'must be a valid calendar date');

export const auditActivityByDayQuerySchema = z
  .object({ from: utcDay, to: utcDay })
  .refine(({ from, to }) => from < to, { message: 'from must be before to', path: ['from'] })
  .refine(
    ({ from, to }) =>
      (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS <=
      AUDIT_ACTIVITY_MAX_WINDOW_DAYS,
    {
      message: `window must not exceed ${AUDIT_ACTIVITY_MAX_WINDOW_DAYS} days`,
      path: ['to'],
    },
  );

export const auditActivityByDayResponseSchema = z.object({
  data: z.array(
    z.object({
      day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      count: z.number().int().nonnegative(),
    }),
  ),
});

const entityKeySchema = z.string().trim().min(1).max(100);

/** Path parameters for `GET /admin/audit-log/entities/:entityType/:entityId`. */
export const entityAuditTrailParamsSchema = z.object({
  entityType: entityKeySchema,
  entityId: entityKeySchema,
});

const auditLogEntrySchema = z.object({
  id: z.string().uuid(),
  actorId: z.string().uuid().nullable(),
  actorLabel: z.string(),
  action: z.string().max(100),
  entityType: z.string(),
  entityId: z.string(),
  metadata: z.record(z.unknown()).nullable(),
  createdAt: z.coerce.date(),
});

/** Successful result: the entity's audit rows, oldest first. */
export const entityAuditTrailResponseSchema = z.object({
  data: z.array(auditLogEntrySchema),
});
