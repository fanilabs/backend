import type { UserRole } from '@prisma/client';

export type { UserRole };

/**
 * `users` reads the account created by the `auth` module but does not own
 * it — this is a narrower, module-local view (no passwordHash), not a
 * cross-module import of auth's domain types (see eslint.config.js: no
 * module may reach into another module's domain/infrastructure directly).
 */
export interface UserRecord {
  id: string;
  email: string;
  role: UserRole;
  emailVerifiedAt: Date | null;
  defaultOrigin: string | null;
  createdAt: Date;
}

export interface WalletAddressRecord {
  id: string;
  userId: string;
  address: string;
  isPrimary: boolean;
  label: string | null;
  verifiedAt: Date | null;
  createdAt: Date;
}

/**
 * A named destination wallet in the owner's private address book. Carries no
 * ownership proof and is never linked to the account's WalletAddressRecords.
 */
export interface RecipientAddressRecord {
  id: string;
  userId: string;
  label: string;
  address: string;
  createdAt: Date;
}
