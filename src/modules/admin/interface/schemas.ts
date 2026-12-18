import { z } from 'zod';

const MAX_ENTITY_TYPE_LENGTH = 100;

const disputeStatus = z.enum(['OPEN', 'RESOLVED_REFUND', 'RESOLVED_PAYOUT', 'SPLIT']);
const userRole = z.enum(['CUSTOMER', 'COURIER', 'FLEET_MANAGER', 'ADMIN']);

const disputeCursor = z
  .string()
  .max(64)
  .refine(
    (cursor) => {
      const separatorIndex = cursor.indexOf('|');
      const chainDeliveryId = cursor.slice(separatorIndex + 1);
      return (
        separatorIndex > 0 &&
        separatorIndex === cursor.lastIndexOf('|') &&
        z.string().datetime().safeParse(cursor.slice(0, separatorIndex)).success &&
        /^(0|[1-9]\d{0,18})$/.test(chainDeliveryId) &&
        BigInt(chainDeliveryId) <= 9_223_372_036_854_775_807n
      );
    },
    { message: 'Invalid dispute cursor' },
  );

export const listOpenDisputesQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(200).optional(),
  after: disputeCursor.optional(),
});
export const listOpenDisputesResponseSchema = z.object({
  data: z.array(
    z.object({
      chainDeliveryId: z.string(),
      status: disputeStatus,
      raisedBy: z.string().max(255),
      raisedAt: z.string().datetime(),
      evidenceCount: z.number().int(),
    }),
  ),
  meta: z.object({
    limit: z.number().int(),
    nextCursor: z.string().nullable(),
  }),
});

export const userIdParamsSchema = z.object({ id: z.string().uuid() });

export const updateUserRoleBodySchema = z.object({
  role: userRole,
  /** Operator justification, retained in the `user.role_updated` audit entry.
   * Required: the audit trail must say why a privilege change was authorized. */
  reason: z.string().trim().min(1).max(500),
});
export const updateUserRoleResponseSchema = z.object({
  data: z.object({ id: z.string().uuid(), email: z.string().max(254), role: userRole }),
});

export const listAuditLogQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(200).optional(),
  before: z.string().uuid().optional(),
  /** Exact match on the entry's actor. Must be a valid UUID. */
  actorId: z.string().uuid().optional(),
  /** Exact match on the entry's action. 1–100 characters (the `action`
   * column is `VARCHAR(100)`). */
  action: z.string().min(1).max(100).optional(),
});
export const listAuditLogResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.string().uuid(),
      actorId: z.string().uuid().nullable(),
      actorLabel: z.string().max(255),
      action: z.string(),
      entityType: z.string().max(MAX_ENTITY_TYPE_LENGTH),
      entityId: z.string(),
      metadata: z.record(z.unknown()).nullable(),
      createdAt: z.string().datetime(),
    }),
  ),
  meta: z.object({
    limit: z.number().int(),
    nextCursor: z.string().uuid().nullable(),
    /** Unpaged total number of audit log rows (#292) — lets the frontend
     * render an "N records" total / page count next to a cursor page. */
    totalCount: z.number().int(),
  }),
});

export const listRegistrationVerificationLagQuerySchema = z.object({
  /** Trailing window of signups to report on, in days (1–365, default 30). */
  days: z.coerce.number().int().positive().max(365).optional(),
});
export const listRegistrationVerificationLagResponseSchema = z.object({
  data: z.array(
    z.object({
      /** UTC calendar day of account creation. */
      cohort: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      registered: z.number().int().nonnegative(),
      verified: z.number().int().nonnegative(),
      outstanding: z.number().int().nonnegative(),
      verificationLagSeconds: z.object({
        median: z.number().int().nonnegative().nullable(),
        average: z.number().int().nonnegative().nullable(),
      }),
    }),
  ),
  meta: z.object({
    days: z.number().int(),
    asOf: z.string().datetime(),
  }),
});
