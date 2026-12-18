import type { RefreshTokenRecord, User, UserRole } from './entities.js';

/**
 * Every dependency the `auth` application layer needs, expressed as a port
 * (interface) it depends on rather than a concrete library/framework. The
 * `infrastructure/` layer provides the real implementations (Prisma,
 * bcrypt, jsonwebtoken); tests provide in-memory ones. Neither this file
 * nor anything in `application/` imports Prisma, bcrypt, or jsonwebtoken
 * directly — see ARCHITECTURE.md §1.
 */

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  create(input: { email: string; passwordHash: string; role: UserRole }): Promise<User>;
  markEmailVerified(id: string): Promise<void>;
  updatePasswordHash(id: string, passwordHash: string): Promise<void>;
  /**
   * Increments the user's tokenVersion by 1, immediately invalidating all
   * outstanding access tokens for that user on their next use (security
   * issue #12). Used by password reset to ensure compromised sessions
   * can't execute authenticated actions post-reset until their tokens expire
   * naturally (~15 min), and by role changes to ensure demoted users lose
   * their former privileges at once rather than retaining them for the
   * token's remaining lifetime.
   */
  incrementTokenVersion(id: string): Promise<void>;
  /**
   * Marks the account deactivated and bumps tokenVersion in one write, so
   * already-issued access tokens stop working with the same statement that
   * blocks new sessions.
   */
  deactivate(id: string, at: Date): Promise<void>;
}

/**
 * Evicts the shared auth guard's cached role/tokenVersion entry for a user
 * (see `shared/http/plugins/auth-guard.ts`). Must never throw — the
 * deactivation has already committed by the time this runs.
 */
export interface AuthContextInvalidator {
  invalidateUser(userId: string): Promise<void>;
}

export interface RefreshTokenRepository {
  create(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    name?: string | null;
  }): Promise<RefreshTokenRecord>;
  findByTokenHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  /** Unrevoked refresh tokens for the user that have not yet expired as of `now`. */
  listActiveForUser(userId: string, now: Date): Promise<RefreshTokenRecord[]>;
  revoke(id: string): Promise<void>;
  revokeAllForUser(userId: string): Promise<void>;
  /** Revokes every active token for `userId` except `keepId`; resolves to how many were revoked. */
  revokeOtherSessionsForUser(userId: string, keepId: string): Promise<number>;
}

export interface RecoveryCodeRepository {
  /**
   * Atomically replaces every recovery code for the user with the given
   * hashes. Older codes — used or not — are deleted in the same transaction,
   * so regeneration invalidates them all.
   */
  replaceAllForUser(userId: string, codeHashes: string[]): Promise<void>;
  /**
   * Atomically marks the code as used. Resolves `true` only for the one caller
   * that flips an unused code for this user; any later or concurrent attempt
   * resolves `false`.
   */
  consume(userId: string, codeHash: string): Promise<boolean>;
}

/**
 * Generates recovery codes and hashes them for storage. Plaintext codes
 * are only ever returned to the caller once; `hash` must normalise the input
 * the same way on every call so a code entered with or without separators
 * still matches.
 */
export interface RecoveryCodeGenerator {
  generate(count: number): string[];
  hash(code: string): string;
}

export interface SignInEventRepository {
  /** Records a successful sign-in and prunes the user's history to its bound. */
  record(input: { userId: string }): Promise<void>;
}

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  compare(plain: string, hash: string): Promise<boolean>;
}

export interface IssuedRefreshToken {
  /** Raw token returned to the client — never persisted as-is. */
  token: string;
  /** Deterministic hash of `token`, safe to persist and re-derive for lookup. */
  tokenHash: string;
  expiresAt: Date;
}

export interface VerifiedRefreshToken {
  userId: string;
  tokenHash: string;
}

/**
 * Handles both session tokens (access/refresh) and single-purpose,
 * stateless verification tokens (email verification, password reset).
 * The latter are signed JWTs with a short TTL rather than their own DB
 * tables — see docs/AUTHENTICATION.md for why, including how a password
 * reset token embeds a fingerprint of the current password hash so it's
 * automatically invalidated the moment the password actually changes.
 */
export interface TokenService {
  issueAccessToken(user: Pick<User, 'id' | 'role' | 'tokenVersion'>): string;
  issueRefreshToken(user: Pick<User, 'id'>): IssuedRefreshToken;
  verifyRefreshToken(token: string): VerifiedRefreshToken;
  /** Deterministic hash with no signature/expiry check — used for revocation
   * lookups (logout) where a best-effort match is enough even if the token
   * is already expired or malformed. */
  hashToken(token: string): string;

  issueEmailVerificationToken(user: Pick<User, 'id' | 'email'>): string;
  verifyEmailVerificationToken(token: string): { userId: string };

  issuePasswordResetToken(user: Pick<User, 'id' | 'passwordHash'>): string;
  verifyPasswordResetToken(token: string, currentPasswordHash: string): { userId: string };
  /** Reads the claimed subject without verifying the signature — used only
   * to know *which* user's current password hash to check the token's
   * fingerprint against before calling `verifyPasswordResetToken`. */
  peekPasswordResetSubject(token: string): string | null;
}

export interface Mailer {
  sendVerificationEmail(to: string, token: string): Promise<void>;
  sendPasswordResetEmail(to: string, token: string): Promise<void>;
  /** Confirms a committed password replacement to the account mailbox. */
  sendPasswordChangedEmail(to: string): Promise<void>;
}

export interface Clock {
  now(): Date;
}
