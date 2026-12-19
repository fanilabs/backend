import type { NotificationChannel, NotificationStatus, NotificationEventType } from '@prisma/client';

export type { NotificationChannel, NotificationStatus, NotificationEventType };

export interface Notification {
  id: string;
  userId: string;
  channel: NotificationChannel;
  type: string;
  payload: Record<string, unknown>;
  status: NotificationStatus;
  readAt: Date | null;
  archivedAt: Date | null;
  sentAt: Date | null;
  failureReason: string | null;
  attempts: number;
  createdAt: Date;
}

/** One user's collected events for one completed UTC day. */
export interface NotificationDigest {
  id: string;
  userId: string;
  /** UTC calendar day (midnight UTC) the digest covers. */
  digestDate: Date;
  createdAt: Date;
  notifications: Notification[];
}

export interface NotificationDigestSubscription {
  userId: string;
  enabled: boolean;
  updatedAt: Date;
}

export interface NotificationPreference {
  id: string;
  userId: string;
  eventType: NotificationEventType;
  disabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}
