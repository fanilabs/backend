import type { DisputeStatus, TemporaryRoleGrantStatus, UserRole } from '@prisma/client';

export type { DisputeStatus, TemporaryRoleGrantStatus, UserRole };

export interface DisputeReviewItem {
  chainDeliveryId: bigint;
  status: DisputeStatus;
  raisedBy: string;
  raisedAt: Date;
  evidenceCount: number;
}

export interface AdminUser {
  id: string;
  email: string;
  role: UserRole;
}

export interface TemporaryRoleGrant {
  id: string;
  userId: string;
  role: UserRole;
  fallbackRole: UserRole;
  expiresAt: Date;
  status: TemporaryRoleGrantStatus;
  createdAt: Date;
  endedAt: Date | null;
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
