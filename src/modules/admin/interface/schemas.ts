import { z } from 'zod';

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
