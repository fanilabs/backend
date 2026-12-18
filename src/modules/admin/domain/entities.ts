import type { DisputeStatus, UserRole } from '@prisma/client';

export type { DisputeStatus, UserRole };

export interface DisputeReviewItem {
  chainDeliveryId: bigint;
  status: DisputeStatus;
  raisedBy: string;
  raisedAt: Date;
  evidenceCount: number;
  /** Internal admin review deadline; `null` when none has been set. */
  reviewDueAt: Date | null;
}

export interface AdminUser {
  id: string;
  email: string;
  role: UserRole;
}

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

export interface DisputeReviewNote {
  id: string;
  chainDeliveryId: bigint;
  authorId: string | null;
  authorLabel: string;
  body: string;
  createdAt: Date;
}

/** One account's signup and verification timestamps — the only two fields
 * the registration verification-lag report reads from `users`. */
export interface RegistrationVerificationRecord {
  createdAt: Date;
  emailVerifiedAt: Date | null;
}

/** One group of audit entries whose `actorId` has been cleared, keyed by the
 * exact `actorLabel` retained on those entries. */
export interface UnlinkedAuditActorGroup {
  actorLabel: string;
  count: number;
}
}
