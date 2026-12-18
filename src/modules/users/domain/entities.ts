import type { NotificationEventType, UserRole } from '@prisma/client';

export type { NotificationEventType, UserRole };

/**
 * `users` reads the account created by the `auth` module but does not own
 * it — this is a narrower, module-local view (no passwordHash), not a
 * cross-module import of auth's domain types (see eslint.config.js: no
 * module may reach into another module's domain/infrastructure directly).
 */
export interface UserRecord {
  id: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  emailVerifiedAt: Date | null;
  /** IANA time zone name, or null when the user has not set one. */
  timezone: string | null;
  createdAt: Date;
}

export interface WalletAddressRecord {
  id: string;
  userId: string;
  address: string;
  isPrimary: boolean;
  verifiedAt: Date | null;
  createdAt: Date;
}

/**
 * Only rows the user has explicitly set exist; an absent (userId, eventType)
 * pair means the default (enabled) behaviour.
 */
export interface NotificationPreferenceRecord {
  userId: string;
  eventType: NotificationEventType;
  disabled: boolean;
}
