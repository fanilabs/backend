import type {
  Notification,
  NotificationChannel,
  NotificationDigest,
  NotificationDigestSubscription,
  NotificationEventType,
  NotificationPreference,
  NotificationStatus,
} from './entities.js';

export interface CreateNotificationInput {
  userId: string;
  channel: NotificationChannel;
  type: string;
  payload: Record<string, unknown>;
}

/** Opaque pagination cursor carrying both `createdAt` and `id` so ties on
 * timestamp never cause rows to be skipped. Clients treat this as an opaque
 * string — the internal structure is an implementation detail of the
 * repository. */
export interface NotificationCursor {
  createdAt: Date;
  id: string;
}

export interface ListNotificationsFilter {
  status?: NotificationStatus;
  /** When `true`, only rows whose `readAt` is `null` are returned.
   * When `false`, only rows whose `readAt` is non-null are returned.
   * Omitting the field places no constraint on read state. */
  unread?: boolean;
  /** When supplied, only rows whose `channel` matches this value are returned. */
  channel?: NotificationChannel;
  limit: number;
  /** Composite keyset cursor — only rows strictly older than this
   * (createdAt, id) pair are returned. Replaces the former timestamp-only
   * `before` field, eliminating duplicate/missing rows at timestamp ties. */
  cursor?: NotificationCursor;
}

/**
 * The read/write model for this module's own `notifications` table —
 * unlike every read model elsewhere in this backend, these rows are not a
 * mirror of on-chain state (there is no `notification_*` contract event to
 * sync from); they're generated as a side effect of `dispatchNotificationsFromEvent`
 * reacting to *other* modules' on-chain events, then mutated by
 * `sendNotification` as delivery is attempted.
 */
export interface NotificationRepository {
  create(input: CreateNotificationInput): Promise<Notification>;
  findById(id: string): Promise<Notification | null>;
  listByUserId(userId: string, filter: ListNotificationsFilter): Promise<Notification[]>;
  markAllRead(userId: string): Promise<number>;
  /** Sets `archivedAt` on the user's own row. Rows that are already archived
   * keep their original timestamp. Returns `null` when no row matches both
   * `id` and `userId`. */
  archive(userId: string, id: string, archivedAt: Date): Promise<Notification | null>;
  markSent(id: string, sentAt: Date): Promise<void>;
  markFailed(id: string, reason?: string): Promise<void>;
}

export interface UserContact {
  userId: string;
  email: string;
}

/**
 * Resolves a linked Stellar wallet address (the only actor identifier any
 * blockchain event carries) to the local account that owns it, and that
 * account's contact email. This reaches into `users`' own `wallet_addresses`
 * table plus the shared `users` table directly — a deliberate exception to
 * every other module's "never touch another module's tables" convention,
 * on the same precedent `auth` and `users` already set by both reading the
 * `users` table directly: `schema.prisma`'s own `User.notifications`
 * relation field ties `Notification` to `User` at the schema level, and
 * identity (who owns which address, how to reach them) is shared substrate
 * here, not `users`-module-private domain state the way a `Delivery` or
 * `Escrow` row is. See `infrastructure/prisma-user-contact-lookup.ts`.
 *
 * Two lookup directions: `findByWalletAddress` resolves an on-chain actor
 * to an account at dispatch time (`dispatch-notifications-from-event.ts`);
 * `findByUserId` re-resolves that account's current email at send time
 * (`send-notification.ts`) rather than freezing it into the stored
 * `Notification` row, so an email address change between dispatch and
 * send (queued jobs can sit for a while under BullMQ's retry/backoff) is
 * honored.
 *
 * Both directions must resolve the *current* email on every call — an
 * adapter must not cache a contact's email across calls, so a lookup
 * performed after the account's email is updated returns the replacement
 * address (see `prisma-user-contact-lookup.integration.spec.ts`).
 */
export interface UserContactLookup {
  findByWalletAddress(address: string): Promise<UserContact | null>;
  findByUserId(userId: string): Promise<UserContact | null>;
}

export interface NotificationEmailInput {
  to: string;
  type: string;
  payload: Record<string, unknown>;
}

/**
 * Channel delivery adapter. Throws on any failure (SMTP error, provider
 * error) rather than silently pretending success — `sendNotification` maps
 * a throw to `FAILED`.
 *
 * `NotificationChannel`'s database enum has three variants (`EMAIL`, `SMS`,
 * `PUSH`), and a persisted row (seed data or any other direct write) can
 * genuinely be `SMS`/`PUSH` even though nothing in this module can produce
 * or send one through the normal dispatch flow. Senders are resolved per
 * channel through `NotificationSenderRegistry` below, so a channel with no
 * registered sender is deferred (left non-terminal) rather than handed to
 * an EMAIL-shaped sender or marked `FAILED` — see `send-notification.ts`'s
 * doc comment. The API response schema (`interface/schemas.ts`) already
 * reflects the full three-variant enum since it must be able to represent
 * whatever the database actually holds regardless of what can currently be
 * sent.
 */
export interface NotificationSender {
  send(input: NotificationEmailInput): Promise<void>;
}

/**
 * Channel routing registry — maps each `NotificationChannel` to the
 * `NotificationSender` configured for it. `sendNotification` resolves the
 * sender for a notification's channel here instead of assuming EMAIL, so
 * SMS/PUSH senders can be adopted incrementally without touching the use
 * case. A channel with no registered sender resolves to `undefined`; the
 * use case treats that as a deferred/skipped delivery (logged as a
 * configuration notice) rather than a terminal failure, so unconfigured
 * channels don't poison `notification_failures_total`.
 */
export interface NotificationSenderRegistry {
  register(channel: NotificationChannel, sender: NotificationSender): void;
  resolve(channel: NotificationChannel): NotificationSender | undefined;
}

/**
 * Producer-side handle onto the `notifications` BullMQ queue
 * (`src/shared/queue/queues.ts`) — enqueues one delivery job per row
 * `dispatchNotificationsFromEvent` creates, consumed by the worker-side
 * processor `infrastructure/queue.ts` wires up around `sendNotification`.
 */
export interface NotificationJobScheduler {
  enqueueDelivery(notificationId: string): Promise<void>;
}

export interface DeliveryParties {
  sender: string;
  recipient: string;
  driver: string | null;
}

/**
 * Resolves a delivery's other parties (sender/recipient/driver addresses)
 * from `deliveries`' own read-model table — the same documented,
 * `ARCHITECTURE.md`-sanctioned cross-module read exception `UserContactLookup`
 * above already establishes for this module, and the same precedent
 * `analytics`/`admin` rely on for their own read-model access
 * (`analytics/domain/ports.ts`, `admin/domain/ports.ts`).
 *
 * Exists so counterparty-facing events — `delivery_confirmed`,
 * `delivery_cancelled`, `DeliveryInTransit`, `escrow_refunded`, and the
 * three `dispute_resolved_*` events — can notify the sender/driver even
 * though none of those events carries a useful address of its own in its
 * payload (see `dispatch-notifications-from-event.ts`'s header comment).
 * `recipient` is exposed for completeness with `Delivery`'s own shape but
 * deliberately never used as a notification target today: every event this
 * port serves is one where the recipient is either the acting party
 * (`delivery_confirmed`) or not a documented interested party for that
 * event, so only `sender`/`driver` are ever candidates in practice.
 */
export interface DeliveryPartyLookup {
  findParties(chainDeliveryId: string): Promise<DeliveryParties | null>;
}

export interface UpsertNotificationPreferenceInput {
  userId: string;
  eventType: NotificationEventType;
  disabled: boolean;
}

export interface NotificationDigestSubscriptionRepository {
  /** Returns false when the user has no row (default: not opted in). */
  isEnabled(userId: string): Promise<boolean>;
  setEnabled(userId: string, enabled: boolean): Promise<NotificationDigestSubscription>;
}

export interface ClaimDailyDigestInput {
  userId: string;
  /** Midnight UTC of the day to batch. The day's window is [digestDate, digestDate + 1 day). */
  digestDate: Date;
}

export interface ClaimDailyDigestResult {
  digest: NotificationDigest;
  /** False when the batch already existed (a retry or a repeat request). */
  created: boolean;
}

/**
 * Creates each user's daily digest batch exactly once. `claimDailyBatch`
 * inserts the (userId, digestDate) batch row and attaches that user's
 * unbatched notifications from the day's window in a single transaction; if
 * the batch already exists, it returns it unchanged and attaches nothing.
 */
export interface NotificationDigestRepository {
  claimDailyBatch(input: ClaimDailyDigestInput): Promise<ClaimDailyDigestResult>;
}

/**
 * Persists and reads per-user, per-event-type notification preferences
 * (#698). Missing rows mean the user has the default (enabled) behavior —
 * the repository never fabricates a default row; absence is the default.
 */
export interface NotificationPreferenceRepository {
  /** Returns all stored preferences for the user. Event types with no row
   * are implicitly enabled — callers must not treat an empty list as "all
   * disabled". */
  listByUserId(userId: string): Promise<NotificationPreference[]>;
  /** Creates or updates the preference for (userId, eventType). */
  upsert(input: UpsertNotificationPreferenceInput): Promise<NotificationPreference>;
  /** Returns true when the user has an explicit disabled:true row for this
   * eventType. Returns false for absent rows (default-enabled) and for
   * rows with disabled:false. */
  isDisabled(userId: string, eventType: NotificationEventType): Promise<boolean>;
}

/**
 * Persists the per-user temporary notification snooze (#808). Missing rows
 * mean no snooze. The repository returns stored expiries as-is; deciding
 * whether an expiry is still in the future is the caller's job.
 */
export interface NotificationSnoozeRepository {
  /** Returns the user's snooze expiry, or null when none is stored. */
  findSnoozedUntil(userId: string): Promise<Date | null>;
  /** Creates or replaces the user's snooze expiry and returns it. */
  upsert(userId: string, snoozedUntil: Date): Promise<Date>;
}

