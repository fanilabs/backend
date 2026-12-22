# API Reference

The live, authoritative reference is generated from the same Zod schemas that validate requests (`fastify-type-provider-zod`) and served at **`/api-docs`** (OpenAPI 3.1 / Swagger UI) whenever the server is running. This document is a human-readable index alongside it — if the two ever disagree, `/api-docs` is correct and this file needs updating.

## Conventions

- All routes are versioned under `/api/v1` except `/health*` and `/api-docs`.
- Success responses: `{ "data": ..., "meta"?: {...} }`.
- Error responses: `{ "error": { "code": "...", "message": "...", "details"?: ... }, "requestId": "<fastify request id>" }` — see `src/shared/errors` for the full code list. The top-level `requestId` lets a user reporting a 500 be correlated to the matching `req.id` in the server's request log line.
- Unmatched routes (unknown paths) return `404 NOT_FOUND` using the same envelope, with a stable generic `"Route not found"` message and a `requestId`.
- Endpoints that require a wallet-owned signature (`sender`, `recipient`, `driver`, `fleet owner` actions per `PHASE_1_DOMAIN_ANALYSIS.md`) live under `/transactions/build/*` and return unsigned XDR — this backend never signs on a user's behalf (`AUTHENTICATION.md`).
- A successful build response contains **only** the unsigned envelope (`{ "data": { "xdr": "<unsigned envelope>" } }`, matching `transactionResponseSchema` in `src/shared/validation/transaction-response.ts`). It does **not** create a pending transaction record, return a receipt ID, or confirm any chain state — construction success is not on-chain confirmation. The underlying resource only reaches its new state once the client signs, submits, and the blockchain indexer observes the corresponding on-chain event. See `ARCHITECTURE.md` §9.

### Wire formats for client authors

Serializers convert large identifiers and dates to JSON-safe primitives. Clients must preserve these representations rather than reinterpreting them.

**Large identifiers are decimal strings.** Delivery IDs (and other bigint-backed identifiers) are serialized as base-10 strings by `serializeDelivery` (`src/modules/deliveries/domain/serialization.ts`). Keep them as strings end-to-end — do **not** coerce to `Number`, which loses precision above `Number.MAX_SAFE_INTEGER` (`9007199254740991`).

```json
{ "data": { "id": "123456789012345678901234567890" } }
```

**Lifecycle timestamps are ISO-8601 UTC strings or explicit `null`.** Date fields on delivery DTOs are serialized with `Date.prototype.toISOString()` (e.g. `"2024-01-15T12:34:56.000Z"`). A lifecycle timestamp that has not yet occurred is serialized as JSON `null` — it is **not** epoch zero (`"1970-01-01T00:00:00.000Z"`). Treat `null` as "not yet set" and only render a date when the value is a non-null string.

```json
{
  "data": {
    "id": "123456789012345678901234567890",
    "createdAt": "2024-01-15T12:34:56.000Z",
    "assignedAt": null,
    "pickedUpAt": null,
    "deliveredAt": null
  }
}
```

**HTTP dates vs. internal ledger timestamps.** All dates on HTTP responses (delivery DTOs, reputation routes in `src/modules/reputation/interface/routes.ts`, admin schemas in `src/modules/admin/interface/schemas.ts`) are ISO-8601 UTC strings as above. Internal ledger timestamps — e.g. Stellar ledger close times — are Unix seconds (integer), not ISO strings; they are an internal representation and are not exposed as-is on the HTTP surface. Do not assume a numeric field on a response is a Unix-seconds timestamp unless the schema documents it as such.

### Build / sign / submit / observe responsibilities

```
  client                backend (implemented)        chain / indexer
  ------                ----------------------        ---------------
  request build  --->   POST /transactions/build/*
                        validate + simulate/prepare
                 <---   { data: { xdr } }  (unsigned)
  sign locally   --->   (private key never leaves client)
  submit         --->   [outside backend surface]  --->  Stellar network
                                                          |
  observe        <---   GET /deliveries*  <---  indexer confirms event
```

Submission and on-chain observation are **outside the implemented backend surface**: this backend does not submit signed envelopes, does not track a pending transaction resource, and exposes no confirmation-polling endpoint. Clients submit the signed envelope themselves and observe resulting state through the public read models (e.g. `GET /deliveries*`) once the indexer has confirmed the event.

## Analytics measurement contract

The analytics routes expose four read-only metrics. They describe **existing** behavior only; caching and freshness are documented separately (#46). Dashboard authors should read the definitions below rather than inferring units or denominators from raw field names.

### 1. GMV (gross merchandise value)

GMV is the sum of **released, verified escrow amounts**, grouped **per token**. Each token's total is reported in that token's own base units — there is **no exchange-rate conversion** to fiat or to any other token. A GMV figure is therefore only meaningful alongside the token it is denominated in; do not add totals across tokens.

```json
{
  "data": {
    "gmv": [
      { "token": "USDC", "amount": "1250000000" },
      { "token": "XLM", "amount": "42000000" }
    ]
  }
}
```

Empty dataset (no released verified escrow yet):

```json
{ "data": { "gmv": [] } }
```

### 2. Completion rate

Completion rate is `completed / total`, where `total` is the number of deliveries in the dataset and `completed` is the number of those deliveries that reached the completed state. When the denominator is zero (no deliveries), the rate is reported as `0` — not `null` and not an error.

```json
{ "data": { "completed": 8, "total": 10, "rate": 0.8 } }
```

Empty dataset:

```json
{ "data": { "completed": 0, "total": 0, "rate": 0 } }
```

### 3. Dispute rate

Dispute rate is `disputed / total`, where `total` is the number of deliveries in the dataset and `disputed` counts **all deliveries that have ever had a dispute raised** — including disputes that have since been resolved. It is **not** a count of currently open disputes. When the denominator is zero, the rate is reported as `0`.

```json
{ "data": { "disputed": 2, "total": 10, "rate": 0.2 } }
```

A delivery that was disputed and later resolved still counts toward `disputed`:

```json
{ "data": { "disputed": 1, "total": 1, "rate": 1 } }
```

Empty dataset:

```json
{ "data": { "disputed": 0, "total": 0, "rate": 0 } }
```

### 4. Delivery count

The fourth metric is the total number of deliveries in the dataset — the same `total` denominator used by the completion and dispute rates. It is a plain count, not a rate.

```json
{ "data": { "total": 10 } }
```

Empty dataset:

```json
{ "data": { "total": 0 } }
```

## Escrow reporting contract

### Disputed balances by initiating wallet

`GET /api/v1/escrow/disputed-balances` — **requires `ADMIN` role** (`401` without a token, `403` for other roles).

Summarises escrows currently in dispute (`status = PAUSED`) grouped by `disputedBy` and `token`. Amounts are in each token's base units and must not be summed across tokens.

- A row with `disputedBy: null` is a dispute recorded without a resolvable initiating wallet. It is reported in its own bucket, never dropped or merged into another wallet's total.
- Rows are sorted by `token`, then `disputedBy` (the `null` bucket first).

Success (`200`):

```json
{
  "data": [
    { "disputedBy": "GABC...", "token": "CTOKEN...", "disputedAmount": "2500", "disputedCount": 2 },
    { "disputedBy": null, "token": "CTOKEN...", "disputedAmount": "100", "disputedCount": 1 }
  ]
}
```

Errors: `401 UNAUTHORIZED`, `403 FORBIDDEN`.

### Wallet escrow statement

`GET /api/v1/escrow/wallets/:address/statement` — public, like `GET /escrow/:chainDeliveryId`.

Returns every escrow in which the Stellar address `:address` is the sender, recipient or driver. Each escrow appears **once**: `roles` lists every role the address holds on it (`SENDER`, `RECIPIENT`, `DRIVER`), so an address occupying two roles on the same escrow receives one row with both roles.

Rows are sorted by `createdAtChain` ascending, then `chainDeliveryId`. The response is not paginated. A malformed `:address` returns `400 VALIDATION_ERROR`; an address with no escrows returns `200` with `"data": []`.

Success (`200`):

```json
{
  "data": [
    {
      "chainDeliveryId": "42",
      "token": "CTOKEN...",
      "amount": "2500",
      "status": "RELEASED",
      "createdAtChain": "2026-12-01T10:00:00.000Z",
      "roles": ["SENDER", "DRIVER"]
    }
  ]
}
```

### Escrow counts by amount band

`POST /api/v1/escrow/amount-bands` — public. Counts escrows of a single `token` that fall into each caller-specified amount band. Counts include escrows of every status.

Request body:

```json
{
  "token": "CTOKEN...",
  "bands": [
    { "lower": "0", "upper": "1000" },
    { "lower": "1000", "upper": "10000" },
    { "lower": "10000", "upper": null }
  ]
}
```

- Bands are **lower-inclusive and upper-exclusive**: `[lower, upper)`. Adjacent bands such as `[0, 1000)` and `[1000, 10000)` do not overlap.
- `upper: null` (or omitted) means the band has no upper bound.
- Amounts are non-negative integer strings in the token's base units.
- Between 1 and 50 bands per request. Bands may be sent in any order; results are returned in request order.
- Validation errors (`400 VALIDATION_ERROR`): an `upper` not greater than its `lower`; overlapping bands (including two bands with the same `lower`, or an unbounded band followed by another band); malformed amounts or token address; an empty or oversized `bands` array.

Success (`200`):

```json
{
  "data": [
    { "lower": "0", "upper": "1000", "count": 14 },
    { "lower": "1000", "upper": "10000", "count": 3 },
    { "lower": "10000", "upper": null, "count": 0 }
  ]
}
```

### Daily net escrow funding

`GET /api/v1/escrow/net-funding?from=YYYY-MM-DD&to=YYYY-MM-DD[&token=C...]` — public.

For each UTC day and token, reports:

- `enteredAmount`: principal of escrows **created** that day (funding in);
- `exitedAmount`: principal **released or refunded** that day (funding out);
- `netAmount`: `enteredAmount − exitedAmount`, a signed integer string.

A same-day funding followed by a full refund therefore nets to `"0"`. All amounts are in the token's base units and must not be summed across tokens.

- `from` and `to` are inclusive. The range may span at most 366 days.
- `token` is optional; omit it to get every token.
- Only days with activity appear, sorted by `date` then `token`.
- Validation errors (`400 VALIDATION_ERROR`): malformed or non-existent dates, `to` before `from`, a range longer than 366 days, or a malformed token address.

Success (`200`):

```json
{
  "data": [
    { "date": "2026-12-01", "token": "CTOKEN...", "enteredAmount": "5000", "exitedAmount": "1200", "netAmount": "3800" },
    { "date": "2026-12-02", "token": "CTOKEN...", "enteredAmount": "300", "exitedAmount": "300", "netAmount": "0" }
  ]
}
```

## Implemented Today

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Liveness/readiness: database + Redis connectivity |
| `GET` | `/health/indexer` | Per-contract blockchain indexer lag (`now_ledger - lastLedgerSeq`); `200` when all tracked contracts are within `INDEXER_LAG_ALERT_LEDGERS`, `503` otherwise. See `EVENT_INDEXER.md`. |
| `GET` | `/api-docs` | Interactive OpenAPI/Swagger UI |
| `POST` | `/api/v1/auth/register` | Create a local account (`email`, `password`) — sends a verification email (logged locally in dev, see `AUTHENTICATION.md`) |
| `POST` | `/api/v1/auth/login` | Exchange credentials for an access + refresh token pair |
| `POST` | `/api/v1/auth/refresh` | Rotate a refresh token for a new access + refresh pair; the presented token is revoked |
| `POST` | `/api/v1/auth/logout` | Revoke a refresh token (idempotent — unknown/already-revoked tokens still return success) |
| `POST` | `/api/v1/auth/deactivate` | Self-service deactivation (bearer auth; body `{ "password" }`, re-verified). Sets `deactivatedAt`, revokes all refresh tokens and invalidates access tokens. Deactivated accounts get `403 FORBIDDEN` on login and refresh. Wrong password → `401 UNAUTHORIZED`. Data is kept. |
| `POST` | `/api/v1/auth/revoke-other-sessions` | Body `{ refreshToken }`. Revokes every other active refresh session of the token's account and keeps the presented session. Returns `{ "data": { "revokedCount": 2 } }`; repeating the call returns `revokedCount: 0`. Invalid, expired or revoked tokens return `401 UNAUTHORIZED`. |
| `POST` | `/api/v1/auth/verify-email` | Consume an email verification token (idempotent) |
| `POST` | `/api/v1/auth/request-email-change` | Stage a replacement email (`email`) for the authenticated user and mail a confirmation token to it; the login email is unchanged until confirmed. Requires `Authorization: Bearer <access token>`. Returns `409 CONFLICT` if another account holds the address, `400 VALIDATION_ERROR` if it equals the current email |
| `POST` | `/api/v1/auth/confirm-email-change` | Consume an email change token (`token`) and make the staged address the login email. Returns `401 UNAUTHORIZED` if the token is invalid, expired, superseded by a newer request, or already used; `409 CONFLICT` if the address was taken after staging |
| `POST` | `/api/v1/auth/request-password-reset` | Always returns success — no user enumeration; sends a reset email only if the address is registered |
| `POST` | `/api/v1/auth/reset-password` | Consume a password reset token, set a new password, revoke all existing sessions, and email a password-changed confirmation to the account address (sent only after the change commits; a failed reset sends nothing) |
| `POST` | `/api/v1/auth/request-login-link` | Passwordless sign-in. Body `{ email }`. Always returns `200 { "data": {} }`; emails a single-use link (15 min TTL) only if the address belongs to an account with a verified email. Unknown and unverified addresses get the identical response. |
| `POST` | `/api/v1/auth/redeem-login-link` | Body `{ token }`. Atomically consumes a login link and returns the same `{ accessToken, refreshToken, user }` payload as `POST /auth/login`. Replaying a redeemed, expired, or unknown link returns `401 UNAUTHORIZED`. |
| `POST` | `/api/v1/auth/service-credentials` | ADMIN only. Issue a scoped machine credential (`name`, `scopes[]`, `expiresAt` — future, at most 365 days out). Returns `{ "data": { id, name, scopes, expiresAt, token } }` (`201`); `token` is shown once and only its hash is stored |
| `DELETE` | `/api/v1/auth/service-credentials/:id` | ADMIN only. Revoke one machine credential (`200`, `{ "data": {} }`); sibling credentials are unaffected; idempotent; `404` for unknown ids |
| `POST` | `/api/v1/auth/service-credentials/authenticate` | Present a machine credential (`credential`); returns `{ "data": { id, name, scopes, expiresAt } }`. Unknown, revoked and expired credentials all return `401` |
| `GET` | `/api/v1/notifications` | List the authenticated user's notifications; optional `status`, `unread`, `channel`, `limit`, and `before` query filters |
| `GET` | `/api/v1/notifications/activity` | Daily notification counts for the authenticated user over `from`..`to` (inclusive UTC dates, `YYYY-MM-DD`, max 90 days). Returns `{ "data": [{ "date": "2026-01-01", "count": 3 }, ...] }`, one entry per day oldest first; days with no notifications return `count: 0`. Missing, malformed, reversed or over-long ranges return `400` |
| `GET` | `/api/v1/notifications/:id` | Get one of the authenticated user's notifications |
| `GET` | `/api/v1/notifications/attempt-distribution` | Count the authenticated user's notifications by `(attempts, status)`; optional `channel` (`EMAIL` \| `SMS` \| `PUSH`) filter. Returns `{ "data": [{ "attempts", "status", "count" }] }` sorted by attempts then status; zero-attempt rows appear as `attempts: 0`. Buckets with no rows are omitted. `400 VALIDATION_ERROR` for an unknown `channel`; `401` unauthenticated |
| `GET` | `/api/v1/notifications/oldest-pending` | Queue triage for the authenticated user: returns `{ "data": { "channels": [{ "channel", "oldestPendingCreatedAt", "ageSeconds" }] } }` with exactly one entry per channel (`EMAIL`, `SMS`, `PUSH`). `oldestPendingCreatedAt` is the creation time of the oldest `PENDING` row on that channel and `ageSeconds` is whole seconds since then; both are `null` when the channel has no `PENDING` rows. Takes no parameters; `401` unauthenticated. |
| `PUT` | `/api/v1/notifications/:id/saved` | Save or unsave one of the authenticated user's notifications: body `{ "saved": true \| false }` (required boolean). Returns `200` with the updated notification (`data.saved` reflects the new value). Only the saved flag changes: `readAt` and delivery `status` are left intact. Errors: `400 VALIDATION_ERROR` (missing or non-boolean `saved`, or malformed id), `401 UNAUTHORIZED`, `403 FORBIDDEN` (notification belongs to another user), `404 NOT_FOUND` (unknown id). Idempotent. |
| `POST` | `/api/v1/notifications/mark-read` | Mark all unread notifications for the authenticated user as read; returns `{ "data": { "count": 5 } }` |
| `GET` | `/api/v1/notifications/delivery-stats` | ADMIN only. Takes no parameters. Counts every stored notification across all users, per channel, by delivery status: `{ "data": [{ "channel", "pending", "sent", "failed", "total", "sentFraction" }] }`, one entry each for `EMAIL`, `SMS`, `PUSH` (zero-filled). `pending` (not yet terminal) and `failed` are reported separately; `total = pending + sent + failed`; `sentFraction = sent / total`, or `null` when `total` is 0. Errors: `401` unauthenticated, `403` not ADMIN. No validation errors apply. |
| `PUT` | `/api/v1/notifications/digest-subscription` | Opt in (`{ "enabled": true }`) or out (`{ "enabled": false }`) of the daily notification digest; returns `{ "data": { "enabled" } }`. Users are opted out until they set `true`. `400 VALIDATION_ERROR` if `enabled` is not a boolean |
| `POST` | `/api/v1/notifications/digests` | Build the authenticated user's digest for one completed UTC day: body `{ "date": "YYYY-MM-DD" }`. Collects that day's notifications not yet in a digest into one batch and returns `{ "data": { id, date, itemCount, items } }` where `items` are notification objects. Returns `201` when this request created the batch and `200` with the existing batch when it was already built (a retry or repeat request attaches nothing and never re-batches the day). Errors: `400 VALIDATION_ERROR` for a malformed or non-existent `date`, or a `date` that is today or later (UTC); `403 FORBIDDEN` when the user has not opted in |
| `GET` | `/api/v1/notifications/preferences/preview` | Preview the caller's effective decision for one event type without dispatching: `?eventType=<NotificationEventType>` → `{ "data": { "eventType", "enabled" } }`. `enabled` is `false` only when the caller has an explicit `disabled: true` preference, matching the check dispatch applies before creating a notification. Writes nothing. A missing or unknown `eventType` → `400 VALIDATION_ERROR`; unauthenticated → `401 UNAUTHORIZED`. |
| `POST` | `/api/v1/notifications/:id/archive` | Archive one of the authenticated user's notifications. Archived rows are hidden from `GET /api/v1/notifications` but remain readable via `GET /api/v1/notifications/:id`. Returns `200 { "data": { "id", "archivedAt" } }`. Idempotent: repeat calls return the original `archivedAt`. `400 VALIDATION_ERROR` if `:id` is not a UUID; `401` unauthenticated; `403` if the notification belongs to another user; `404` if it does not exist |
| `GET` | `/api/v1/indexer/topic-frequency` | ADMIN only. Count stored blockchain events per `contractName` and primary topic (`topic[0]`) for an inclusive `fromLedger`–`toLedger` interval on the configured network. Events with no topics are returned as `primaryTopic: null`. Returns `{ "data": [{ "contractName", "primaryTopic", "count" }] }`, sorted by contract then topic (nulls last). `400` if a bound is not a non-negative integer, exceeds `Number.MAX_SAFE_INTEGER`, or `fromLedger > toLedger`; `401` unauthenticated; `403` not ADMIN. |
| `GET` | `/api/v1/indexer/processing-delay` | **ADMIN only.** Measures `processedAt - ingestedAt` (in ms) for processed `blockchain_events` grouped by `contractName` on the configured network (optional query filter `contractName`). Returns `{ "data": [{ "contractName", "processedCount", "pendingCount", "averageDelayMs", "maxDelayMs" }] }` sorted by `contractName`. Unprocessed events (`processedAt` null) are counted in `pendingCount` and excluded from `averageDelayMs`/`maxDelayMs` (`null` when `processedCount` is 0). Errors: `400 VALIDATION_ERROR` for invalid/unknown query parameters; `401` unauthenticated; `403` not ADMIN. |

All `/api/v1/notifications*` routes require authentication. The mark-read endpoint scopes updates to the authenticated user and does not change notification delivery status. The archive endpoint only sets `archivedAt` on the authenticated user's own notification; it does not change delivery status or read state.

#### Notification list filters

`GET /api/v1/notifications` accepts six optional query filters:

| Parameter | Type | Description |
|---|---|---|
| `status` | `PENDING` \| `SENT` \| `FAILED` | Returns only notifications with this delivery status. |
| `unread` | `true` \| `false` | `true` returns only rows whose `readAt` is null; `false` returns only rows whose `readAt` is non-null. Omitting the parameter places no constraint on read state. |
| `channel` | `EMAIL` \| `SMS` \| `PUSH` | Returns only notifications from this channel. |
| `saved` | `true` \| `false` | Saved-items query: `true` returns only bookmarked notifications (see `PUT /notifications/:id/saved`); `false` returns only unsaved ones. Omitting the parameter places no constraint on saved state. |
| `limit` | integer 1–100 | Page size. Default: 20. |
| `before` | ISO 8601 datetime | Cursor — returns only notifications older than this timestamp. Pass the previous page's `meta.nextCursor` to fetch the next page. |

All supplied filters combine as a logical AND. `meta.nextCursor` is `null` on the last page.

All `auth` error responses use the shared envelope: `409 CONFLICT` (duplicate email), `401 UNAUTHORIZED` (bad credentials / invalid or expired token), `400 VALIDATION_ERROR` (malformed request body). See `AUTHENTICATION.md` for the full design (token formats, rotation, password-reset fingerprinting).

### Users

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/users/me` | The authenticated user's profile (including the private `displayName`, `null` when unset, `timezone`, an IANA name or `null` if unset, and `preferredLanguage`, a canonical BCP 47 tag or `null` when unset) plus linked wallet addresses and `defaultOrigin` (requires `Authorization: Bearer <access token>`) |
| `PATCH` | `/api/v1/users/me` | Set or clear the private display name. Body `{ displayName }` where `displayName` is a string or `null`. Strings are trimmed and must be 1–100 characters after trimming; `null` clears the name back to unset. Success → `{ data: { id, displayName } }`. Whitespace-only or empty strings, names over 100 characters, and a missing key fail with `400 VALIDATION_ERROR` (`details.fields` names `displayName`). |
| `PATCH` | `/api/v1/users/me` | Set the account timezone for local-time reporting: `{ timezone }` → `{ id, timezone }`. `timezone` must be a canonical IANA zone name (e.g. `America/New_York`, `UTC`); aliases such as `US/Eastern` and offsets such as `+05:00` are rejected with `400 VALIDATION_ERROR`. The value is stored and returned verbatim, so DST-observing zones round-trip unchanged. |
| `GET` | `/api/v1/users/me/export` | Versioned account data inventory: `{ version: 1, exportedAt, profile, wallets, preferences: { notifications: [{ eventType, disabled }] } }`. Excludes credentials, token hashes and other accounts' records. `preferences.notifications` lists only explicitly set preferences; an absent `eventType` means enabled. |
| `PUT` | `/api/v1/users/me/language` | Set or clear the preferred language: `{ preferredLanguage }` → `{ preferredLanguage }`. Accepts any well-formed BCP 47 tag in any equivalent spelling (`en-us`, `EN_US`, `en-US` all store as `en-US`; legacy aliases such as `iw` store as `he`); `null` clears it. Extensions, private-use and variant subtags are rejected. Malformed input → `400 VALIDATION_ERROR` |
| `PUT` | `/api/v1/users/me/default-origin` | Set the private default pickup origin used to prefill new shipments — `{ origin }` → `{ defaultOrigin }`. `origin` is a non-blank string up to 200 characters (trimmed), or `null` to clear. Returns `400 VALIDATION_ERROR` for a blank or over-long string. Visible only to the owner; changing it never modifies existing deliveries. |
| `GET` | `/api/v1/users/me/wallets` | List the authenticated user's linked wallet addresses |
| `GET` | `/api/v1/users/me/delivery-summary` | Count deliveries involving any of the user's currently verified wallets, grouped by role: `{ data: { sender, recipient, driver } }`. A delivery is counted once per role it matches, so a delivery where the user's wallets are both sender and recipient counts toward each. Takes no parameters; unverified wallets are excluded. Errors: `401 UNAUTHORIZED` when unauthenticated (the only applicable error). |
| `POST` | `/api/v1/users/me/wallets/challenge` | Issue a short-TTL (5m) challenge string for a Stellar address the client wants to link — `{ address }` → `{ challenge }` |
| `POST` | `/api/v1/users/me/wallets/confirm` | Complete linking: `{ address, challenge, signature }`, where `signature` is the ed25519 signature (base64) of `challenge` produced by the wallet's own key. The first wallet a user links becomes their primary. A newly created link queues an account security email (`account.wallet_linked`) to the user's address; replayed or repeated confirmations of an already-linked wallet send nothing further. |
| `DELETE` | `/api/v1/users/me/wallets/:id` | Unlink a wallet (must belong to the requesting user — `403 FORBIDDEN` otherwise) |
| `GET` | `/api/v1/users/me/wallets/history` | Private, chronological (oldest first) wallet link history: `{ data: [{ id, walletId, address, action: "LINKED" \| "UNLINKED", occurredAt }] }`. Unlinked wallets stay visible here after they leave `GET /users/me/wallets`. No request body or query parameters. |
| `GET` | `/api/v1/users/me/recipients` | List the caller's private recipient address book (`{ id, label, address, createdAt }[]`, oldest first) |
| `POST` | `/api/v1/users/me/recipients` | Save a named destination address to the caller's address book: `{ label, address }` (`label` 1–64 chars after trimming; `address` a Stellar `G…` public key). Returns the saved entry. Validation failures → `400 VALIDATION_ERROR`; the same address already saved by the caller → `409 CONFLICT`. An entry is a convenience record only: it does **not** prove the caller controls the address and does **not** link it to the account's wallets (use the wallet-linking flow above for that). |

All `/api/v1/users/*` routes require authentication; unauthenticated requests get `401 UNAUTHORIZED`. See `AUTHENTICATION.md` § Wallet Linking for the full challenge/signature design and why it never touches a private key.

### Admin

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/v1/admin/users/:id/role/preview` | Read-only preview of a role change — body `{ role }` → `{ data: { userId, currentRole, proposedRole, roleChanged, invalidatesAccessTokens } }`. Writes no user state and no audit-log record. Applying the change via `POST /api/v1/admin/users/:id/role` always revokes the target's sessions, so `invalidatesAccessTokens` is `true`. |

All `/api/v1/admin/*` routes require `ADMIN`. The preview returns the same errors the real change would: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN` (own role), `404 NOT_FOUND`, `409 CONFLICT` (last administrator).

### Drivers

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/drivers/compare?left=<G…>&right=<G…>` | Compare two driver reputation profiles side by side. Returns `{ "data": { "left": { address, profile }, "right": { address, profile } } }`, where `profile` carries `reputationScore`, `tier`, `kycVerified`, `deliveriesCompleted` and `legacyDeliveriesCompleted`, or is `null` when no profile is registered for that address. Missing profiles are reported per side and do not fail the request. `400 VALIDATION_ERROR` if either address is not a valid Stellar public key. |

### Deliveries

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/deliveries` | List deliveries — public read model, optional `senderAddress`/`recipientAddress`/`driverAddress`/`status` query filters, plus optional `createdAfter` (inclusive) and `createdBefore` (exclusive) UTC ISO-8601 bounds on the on-chain creation time. Filters combine as an intersection; `createdAfter` must be earlier than `createdBefore` (otherwise `400 VALIDATION_ERROR`). Results are ordered by `createdAtChain` descending |
| `GET` | `/api/v1/deliveries/search/cargo-requirements` | Find PENDING (unassigned) deliveries matching optional `cargoCategory`, `fragile` (`true`/`false`) and `maxWeightGrams` (inclusive limit) — for matching available carrying capacity. Filters intersect; `400 VALIDATION_ERROR` on invalid values |
| `GET` | `/api/v1/deliveries/dispatch/unassigned` | Dispatch view: PENDING deliveries with no driver, grouped by `origin` (groups sorted by origin). A delivery leaves the view once a driver is assigned |
| `GET` | `/api/v1/deliveries/:chainDeliveryId/milestones` | Recorded lifecycle milestones (`CREATED`, `TRANSIT_STARTED`, `DELIVERED`) in chronological order, from the chain timestamps. Only milestones that have occurred are included; a pending shipment returns only `CREATED`. `404` if not yet indexed |
| `GET` | `/api/v1/deliveries/:chainDeliveryId` | Get one delivery by its on-chain id (`404` if not yet indexed) |
| `POST` | `/api/v1/deliveries/lookup` | Look up several deliveries in one request. Body `{ "chainDeliveryIds": ["1", "2", ...] }` with 1–50 decimal-string IDs. Returns `{ "data": [{ "chainDeliveryId", "delivery" }] }` with one entry per requested ID, in request order (duplicates included). A missing record is reported as `"delivery": null`. `400` for an empty list, more than 50 IDs, or a non-numeric ID; `401` without a valid token. |
| `GET` | `/api/v1/deliveries/stats/delivered-weight-by-category` | Delivered weight and shipment count per cargo category, for freight capacity planning. Only `DELIVERED` shipments count. Returns all five categories in a fixed order as `{ "data": [{ "cargoCategory", "deliveredWeightGrams", "shipmentCount" }] }`; `deliveredWeightGrams` is a decimal string because totals can exceed the safe integer range. Categories with no deliveries report `"0"` and `0`. `401` without a valid token. |
| `GET` | `/api/v1/deliveries/data-quality/timestamp-conflicts` | **ADMIN only.** Data-quality report of deliveries whose milestone timestamps are out of order. Returns `{ "data": [{ "chainDeliveryId", "fields": [earlier, later] }] }`, one entry per violated pair among `createdAtChain`, `transitStartedAt`, `deliveredAt`; `fields` is in the order the events must occur, so the stored values are reversed. Empty dataset returns `{ "data": [] }`. `401` without a valid token, `403` for non-admin callers. |
| `GET` | `/api/v1/escrow/liabilities` | Outstanding escrow liability per token, for finance reconciliation. `lockedAmount` sums `LOCKED` principal and `disputedAmount` sums `PAUSED` principal (frozen by a raised dispute). Both are exact decimal strings in the token's smallest unit. Returns `{ "data": [{ "token", "lockedAmount", "disputedAmount" }] }` sorted by token, with each token reported separately and never summed across tokens. `401` without a valid token. |
| `POST` | `/api/v1/transactions/build/create-delivery` | Unsigned XDR for `delivery_contract.create_delivery` — `{ senderAddress, recipientAddress, origin, destination, ... }` |

### Admin

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/admin/registrations/verification-lag` | Requires `ADMIN`. Registration verification lag per signup cohort — see below |
| `GET` | `/api/v1/admin/audit-log/activity-by-day` | Requires `ADMIN`. Audit-log entries counted per UTC day over a bounded window — see below |

`GET /api/v1/admin/audit-log/activity-by-day` takes two required query parameters, `from` and `to`, each a `YYYY-MM-DD` UTC calendar date. The window is `[from, to)`: `from` is included and `to` is excluded. `from` must be before `to`, and the window may span at most 90 days. Any other input returns `400 VALIDATION_ERROR`, including malformed dates, dates that are not real calendar days, and windows that break these bounds. `401` without a valid token and `403` for non-admin callers.

The response's `data` array has one entry per UTC day in the window, oldest first, including days with zero audit-log entries:

```json
{
  "data": [
    { "day": "2026-01-01", "count": 12 },
    { "day": "2026-01-02", "count": 0 },
    { "day": "2026-01-03", "count": 4 }
  ]
}
```

`GET /api/v1/admin/registrations/verification-lag` takes one optional query parameter, `days` (integer 1–365, default 30). Any other value returns `400 VALIDATION_ERROR`. The window is the trailing `days` days ending now.

Accounts are grouped into cohorts by the UTC calendar day they were created. The response's `data` array has one entry per cohort that has at least one signup, oldest first:

```json
{
  "data": [
    {
      "cohort": "2026-12-01",
      "registered": 12,
      "verified": 10,
      "outstanding": 2,
      "verificationLagSeconds": { "median": 84, "average": 311 }
    }
  ],
  "meta": { "days": 30, "asOf": "2026-12-18T09:00:00.000Z" }
}
```

- `registered` = `verified + outstanding`.
- `outstanding` counts accounts whose email is still unverified. They are excluded from the lag statistics entirely.
- `verificationLagSeconds.median` and `.average` are computed over `verified` accounts only, from `createdAt` to `emailVerifiedAt`, rounded to whole seconds. Both are `null` when the cohort has no verified accounts.

### Reputation

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/drivers/awaiting-first-delivery` | Onboarding view: drivers with `deliveriesCompleted = 0` (canonical count only), ordered by `registeredAt` ascending, then address. A nonzero `legacyDeliveriesCompleted` does not exclude a driver. Query: optional `cursor` (address of the last item of the previous page) and `limit` (1–100, default 20). Returns `{ data: { items, nextCursor } }` with the same driver DTO as `GET /api/v1/drivers`; `nextCursor` is `null` on the last page. Errors: `400 VALIDATION_ERROR` for a malformed `cursor` or an out-of-range `limit`. An unknown `cursor` returns an empty page. |

### Disputes

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/disputes/resolver-outcomes` | **ADMIN only.** Per-resolver report over resolved disputes. Open disputes are excluded. For each `resolverId` (the account that resolved the case): `resolutionCount`, `shareObservationCount` (resolved cases with a recorded `senderShareBps`), `missingShareObservationCount` (resolved cases with none, left out of the average), and `averageSenderShareBps` (mean over observed shares, 2 decimals, `null` if none). Sorted by `resolverId`. |
| `GET` | `/api/v1/disputes/:chainDeliveryId/evidence-manifest` | Authenticated. Stable evidence inventory: `{ evidenceId, hash, mediaType, createdAt }` per item, sorted by `createdAt` then `evidenceId`. Storage paths are never included. Access follows the evidence download rules: an ADMIN gets every item; a participant gets `403` once the case is no longer `OPEN`, and while it is open gets only the items they could download (the raiser sees all items, an uploader sees their own, and legacy rows fall back to current wallet ownership). |
| `GET` | `/api/v1/disputes/evidence-hashes/:evidenceHash/cases` | **ADMIN only.** Reviewer lookup for a 64-char hex SHA-256 digest: returns `caseCount` and the distinct cases (`disputeId`, `chainDeliveryId`, `status`) that hold evidence with that hash, sorted by `chainDeliveryId`. A case that holds the hash on several evidence rows is counted once. An unknown hash returns `caseCount: 0` and an empty list. |
| `GET` | `/api/v1/disputes/:chainDeliveryId/journal` | Chronological case journal — the opening (`DISPUTE_OPENED`, `occurredAt` = `raisedAt`), every evidence submission (`EVIDENCE_SUBMITTED`, `occurredAt` = evidence `createdAt`, with `evidenceId` and `hash`), and the resolution (`DISPUTE_RESOLVED`, `occurredAt` = `resolvedAt`, with `status`) when one exists. Events are sorted by `occurredAt`; ties are ordered opening → evidence (by `evidenceId`) → resolution, so the same case always returns the same sequence. `404` if the dispute is not indexed. |
| `GET` | `/api/v1/disputes/first-evidence-delay` | **ADMIN only.** Takes no query parameters. Measures earliest evidence creation minus dispute opening (`min(evidence.createdAt) - dispute.raisedAt`, in ms) grouped by UTC opening week (`YYYY-MM-DD` Monday). Returns `{ "data": { "weeks": [{ "openingWeek", "sampleCount", "averageDelayMs", "withoutEvidenceCount" }], "withoutEvidenceCount" } }`. Cases without evidence are excluded from `sampleCount`/`averageDelayMs` (`null` when `sampleCount` is 0) and reported separately in `withoutEvidenceCount`. Errors: `400 VALIDATION_ERROR` for unexpected query parameters; `401` unauthenticated; `403` not ADMIN. |
| `GET` | `/api/v1/disputes/evidence/:evidenceId/download` | Authenticated. Downloads an evidence file for an ADMIN or authorized participant while the dispute is `OPEN`. Appends a restricted `evidence.downloaded` audit event only when the download succeeds; denied (`403`), missing (`404`), or unauthenticated (`401`) requests never record an access. Errors: `400 VALIDATION_ERROR` for non-UUID `evidenceId`; `401` unauthenticated; `403` forbidden; `404` not found. |
| `GET` | `/api/v1/disputes/evidence/:evidenceId/access-audit` | **ADMIN only.** Lists restricted audit events recorded for successful authenticated downloads of an evidence item: `{ "data": { "evidenceId", "accesses": [{ "id", "actorId", "actorLabel", "actorRole", "accessedAt" }] } }`. Errors: `400 VALIDATION_ERROR` for non-UUID `evidenceId`; `401` unauthenticated; `403` not ADMIN; `404` if evidence not found. |
| `PUT` | `/api/v1/disputes/:chainDeliveryId/exhibits` | **ADMIN only.** Assigns one or more evidence items (`{ "name", "evidenceIds" }`) to a named exhibit for structured review. Returns `{ "data": { "disputeId", "chainDeliveryId", "name", "evidenceIds" } }`. Rejects any evidence item belonging to another dispute case with `400 VALIDATION_ERROR`. Errors: `400 VALIDATION_ERROR` for invalid input or cross-case evidence; `401` unauthenticated; `403` not ADMIN; `404` if dispute or evidence not found. |
| `GET` | `/api/v1/disputes/:chainDeliveryId/exhibits` | **ADMIN only.** Lists named exhibits and their assigned evidence items for a dispute: `{ "data": { "disputeId", "chainDeliveryId", "exhibits": [{ "name", "items": [{ "evidenceId", "hash", "contentType", "uploadedBy", "createdAt" }] }] } }`. Errors: `400 VALIDATION_ERROR` for invalid `chainDeliveryId`; `401` unauthenticated; `403` not ADMIN; `404` if dispute not found. |

Response: `{ "data": { "disputeId", "chainDeliveryId", "events": [ { "type", "occurredAt", ... } ] } }`.

### Reputation

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/drivers/:address/reputation/percentile` | Score percentile of a registered driver. `:address` is a Stellar `G…` public key. Returns `{ "data": { "address", "reputationScore", "percentile" } }`, where `percentile` is the fraction of registered drivers whose `reputationScore` is at or below this driver's score, in (0, 1]. Drivers with equal scores get the same value. `400 VALIDATION_ERROR` for a malformed address; `404 NOT_FOUND` if no driver profile exists for the address. |

## Prisma / database error mapping

The shared error handler (`src/shared/errors/error-handler.ts`) translates Prisma errors into the standard error envelope. The table below lists every Prisma code that currently has an explicit mapping; the contract is asserted by `src/shared/errors/error-handler.spec.ts`.

| Prisma code | HTTP status | Error `code` | `Retry-After` | Notes |
|---|---|---|---|---|
| `P1001` | `503` | `SERVICE_UNAVAILABLE` | — | Database unreachable |
| `P1002` | `504` | `GATEWAY_TIMEOUT` | — | Database operation timed out |
| `P2000` | `400` | `VALIDATION_ERROR` | — | Value too long for a column |
| `P2004` | `400` | `VALIDATION_ERROR` | — | Constraint failed on the database |
| `P2011` | `400` | `VALIDATION_ERROR` | — | Null constraint violation |
| `P2024` | `503` | `SERVICE_UNAVAILABLE` | `1` (one second) | Transient connection-pool pressure — safe to retry after the advertised delay |
| any other code | `500` | `INTERNAL_ERROR` | — | Unmapped Prisma codes are masked as generic `500` responses; raw database metadata is never returned to clients |

Clients should treat `P2024` as a transient condition: honor the `Retry-After` header (in seconds) before retrying the request. All other mapped codes are deterministic and should not be retried without changing the request.

## Fleet queries

### Find fleets by owner wallet

`GET /api/v1/fleets?ownerAddress=<wallet>&page=1&limit=20` requires a bearer
access token. The owner wallet must be a valid Stellar public key and is
matched exactly. The one-based page defaults to 1 (maximum 10,000,000).
The page size defaults to 20 and accepts 1 through 100.

The response contains `data` with fleet summaries (local `id`, decimal string
`chainFleetId`, `ownerAddress`, `treasuryAddress`, `createdAt`, and `updatedAt`)
and `meta` with `page` and `limit`. Results are newest first, with descending
chain fleet ID breaking timestamp ties. Advance `page` until a short or empty
page is returned. Invalid inputs return `400 VALIDATION_ERROR`. Missing or
invalid credentials return `401 UNAUTHORIZED`.

### Find fleets by treasury wallet

`GET /api/v1/fleets/by-treasury?treasuryAddress=<wallet>&page=1&limit=20`
requires a bearer access token and a valid Stellar public key. It matches
the stored treasury address exactly, including case. Pagination, ordering,
and the response shape match the owner lookup. Invalid inputs return
`400 VALIDATION_ERROR`. Missing or invalid credentials return `401 UNAUTHORIZED`.

### Invitation acceptance latency

`GET /api/v1/fleets/{chainFleetId}/invitation-latency` requires a bearer access
token and a non-negative decimal chain fleet ID that fits in a signed 64-bit
integer. The response contains `data.count`, `data.averageMs`, `data.minMs`,
and `data.maxMs`. Each recorded acceptance contributes its `acceptedAt` minus
`invitedAt` in milliseconds, including accepted memberships later removed.
Memberships without `acceptedAt` are excluded. Values use the persisted
timestamps, so an acceptance indexed without its original invitation can
reflect a fallback invitation time. When the sample count is zero, the
average, minimum, and maximum are null.

Invalid IDs return `400 VALIDATION_ERROR`, missing or invalid credentials
return `401 UNAUTHORIZED`, and an unknown fleet returns `404 FLEET_NOT_FOUND`.

### Export a fleet membership roster

`GET /api/v1/fleets/{chainFleetId}/roster.csv` requires a bearer access
token and accepts the same chain fleet IDs as the latency endpoint. The
response is a UTF-8 `text/csv` attachment with CRLF record endings and
`driverAddress,status` as the first line, even when the fleet is empty.
Rows are ordered by driver address and include every recorded membership,
including removed memberships. The status column preserves the recorded
`PENDING` or `ACTIVE` value. Fields containing commas, quotes, or line
breaks are quoted, with embedded quotes doubled.

Invalid IDs return `400 VALIDATION_ERROR`, missing or invalid credentials
return `401 UNAUTHORIZED`, and an unknown fleet returns `404 FLEET_NOT_FOUND`.

## Driver registration trends

### Count new driver registrations by month

`GET /api/v1/drivers/registration-trends` takes no parameters and returns the
number of driver profiles registered in each UTC calendar month. Each item has
`month` (`YYYY-MM`, UTC) and `count`. Profiles are bucketed by the persisted
`registeredAt` value, not by the row's database insertion time (`createdAt`),
so profiles inserted later by a backfill are counted in the month they were
originally registered. Items are ordered by month ascending. Months with no
registrations are omitted rather than returned with a zero count.

```json
{
  "data": {
    "items": [
      { "month": "2026-01", "count": 3 },
      { "month": "2026-02", "count": 1 }
    ]
  }
}
```

Empty dataset (no driver profiles yet):

```json
{ "data": { "items": [] } }
```

The route has no request inputs, so it has no `400 VALIDATION_ERROR` cases.
Failures use the standard error envelope.

## Driver workload concentration (#856)

`GET /api/v1/analytics/driver-concentration` (ADMIN) reports the share of
completed deliveries handled by the busiest drivers. Ties are broken by driver
id ascending and the total sample size is always returned.

## Export indexed events (#849)

`GET /api/v1/indexer/events/export` (ADMIN) streams a bounded (max 1000),
ledger-ordered NDJSON extract by network and contract. Ledger numbers are
emitted as strings to preserve precision beyond 2^53.

## Checkpoint movement history (#850)

`GET /api/v1/indexer/checkpoint-history` (ADMIN) exposes recent ledger
positions. Writing an unchanged position does not create a movement entry, so a
long stall is distinguishable from a recent restart.

## Indexed event volume by ledger (#851)

`GET /api/v1/indexer/event-volume` (ADMIN) returns per-ledger counts over a
bounded interval (max 1000 ledgers). Ledgers with no stored events appear with
`count: 0`.

## Preview indexer replay range (#852)

`GET /api/v1/indexer/replay-preview` (ADMIN) counts candidate stored events and
shows the first/last matching ledger positions. The operation is strictly
read-only: checkpoints, event state and read models are never modified.

## First topic observations (#853)

`GET /api/v1/indexer/new-topics` (ADMIN) returns the first ledger at which each
contract topic signature was seen. Repeated events do not reset `firstLedger`.

## Pickup wait duration (#854)

`GET /api/v1/analytics/pickup-wait` (ADMIN) reports `transitStartedAt -
createdAtChain` statistics. Missing/reversed timestamps are excluded and their
counts are returned alongside the sample size.

## In-transit cargo weight (#855)

`GET /api/v1/analytics/in-transit-weight` (ADMIN) returns the sum of
`weightGrams` for `IN_TRANSIT` deliveries by category. Delivered shipments are
excluded from the current load immediately.

## Daily unique delivery participants (#859)

`GET /api/v1/analytics/unique-participants` (ADMIN) counts distinct sender/recipient/driver wallets per UTC day; a wallet in several roles counts once.
