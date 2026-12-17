import { z } from 'zod';
import { chainId } from '../../../shared/validation/chain-id.js';
import { stellarAddress } from '../../../shared/validation/stellar-address.js';
import { tokenAddress } from '../../../shared/validation/token-address.js';

export { transactionResponseSchema } from '../../../shared/validation/transaction-response.js';

const chainDeliveryId = chainId.max(128, 'chainDeliveryId must be at most 128 characters');
// Module-specific: a token amount that happens to share the digit-string
// shape of `chainId` but is a distinct concept — kept local by design.
const amount = z
  .string()
  .regex(/^\d+$/, 'Must be a non-negative integer string')
  .refine(
    (val) => {
      try {
        return BigInt(val) > 0n;
      } catch {
        return false;
      }
    },
    { message: 'amount must be greater than zero' },
  );
const escrowStatus = z.enum(['LOCKED', 'RELEASED', 'REFUNDED', 'PAUSED']);

// Stellar StrKey ed25519 public keys are 56 characters; cap address strings
// to a safe bound to reject oversized payloads before they reach the DB.
const address = z.string().max(56, 'Address must be at most 56 characters');

const escrowDto = z.object({
  id: z.string().uuid(),
  chainDeliveryId: z.string(),
  senderAddress: address,
  recipientAddress: address,
  driverAddress: address,
  token: z.string(),
  amount: z.string(),
  platformFee: z.string().max(100).nullable(),
  status: escrowStatus,
  disputedBy: z.string().nullable(),
  disputedAt: z.string().datetime().nullable(),
  releasedAt: z.string().datetime().nullable(),
  refundedAt: z.string().datetime().nullable(),
  createdAtChain: z.string().datetime(),
});

export const escrowIdParamsSchema = z.object({ chainDeliveryId });
export const getEscrowResponseSchema = z.object({ data: escrowDto });

export const createEscrowBodySchema = z.object({
  senderAddress: stellarAddress,
  recipientAddress: stellarAddress,
  driverAddress: stellarAddress,
  chainDeliveryId,
  token: tokenAddress,
  amount,
});

export const releaseEscrowBodySchema = z.object({
  callerAddress: stellarAddress,
  chainDeliveryId,
});

export const refundEscrowBodySchema = z.object({
  callerAddress: stellarAddress,
  chainDeliveryId,
});

const isoDateTime = z.string().datetime({ message: 'Must be an ISO 8601 date-time' });

/**
 * Query for `GET /escrow/fee-statement`.
 *
 * `releasedFrom` is inclusive and `releasedBefore` is exclusive, both applied
 * to the escrow's `releasedAt`. Omitting both returns every released escrow.
 *
 * Validation errors: a malformed date-time, or a `releasedFrom` that is not
 * strictly earlier than `releasedBefore`, is rejected with `400`.
 */
export const feeStatementQuerySchema = z
  .object({
    releasedFrom: isoDateTime.optional().describe('Inclusive lower bound on releasedAt (ISO 8601).'),
    releasedBefore: isoDateTime
      .optional()
      .describe('Exclusive upper bound on releasedAt (ISO 8601).'),
  })
  .refine(
    (query) =>
      query.releasedFrom === undefined ||
      query.releasedBefore === undefined ||
      new Date(query.releasedFrom).getTime() < new Date(query.releasedBefore).getTime(),
    { message: 'releasedFrom must be earlier than releasedBefore', path: ['releasedFrom'] },
  );

/**
 * One row per (release month, token). `recordedFeeTotal` sums only recorded
 * fees. `zeroFeeCount` is the subset of `recordedFeeCount` with a fee of
 * exactly zero. `missingFeeCount` counts released escrows with no fee
 * observation; they are never folded into the zero count.
 */
const feeStatementRowDto = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Must be YYYY-MM (UTC release month)'),
  token: z.string(),
  recordedFeeTotal: z.string().regex(/^\d+$/),
  recordedFeeCount: z.number().int().nonnegative(),
  zeroFeeCount: z.number().int().nonnegative(),
  missingFeeCount: z.number().int().nonnegative(),
});

export const feeStatementResponseSchema = z.object({ data: z.array(feeStatementRowDto) });

/**
 * Opaque refund-journal cursor: `<refundedAt ISO 8601>|<escrow id>`, the
 * position of the last row on the previous page. Splitting on the first `|`
 * is safe because ISO timestamps never contain one.
 */
export function decodeRefundJournalCursor(
  cursor: string,
): { refundedAt: Date; id: string } | null {
  const separatorIndex = cursor.indexOf('|');
  if (separatorIndex < 0) return null;
  const refundedAtText = cursor.slice(0, separatorIndex);
  const id = cursor.slice(separatorIndex + 1);
  if (!z.string().datetime().safeParse(refundedAtText).success) return null;
  if (!z.string().uuid().safeParse(id).success) return null;
  return { refundedAt: new Date(refundedAtText), id };
}

export function encodeRefundJournalCursor(position: { refundedAt: Date; id: string }): string {
  return `${position.refundedAt.toISOString()}|${position.id}`;
}

/**
 * Query for `GET /escrow/refunds`.
 *
 * `limit` is an integer from 1 to 200 (default 50). `cursor` is the
 * `nextCursor` returned by the previous page; omit it for the first page.
 * Malformed values are rejected with `400`.
 */
export const refundJournalQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int('limit must be an integer')
    .min(1, 'limit must be at least 1')
    .max(200, 'limit must be at most 200')
    .optional()
    .describe('Page size, 1 to 200. Defaults to 50.'),
  cursor: z
    .string()
    .optional()
    .refine((value) => value === undefined || decodeRefundJournalCursor(value) !== null, {
      message: 'Invalid refund journal cursor',
    })
    .describe('Opaque cursor from the previous page nextCursor.'),
});

export const refundJournalResponseSchema = z.object({
  data: z.array(escrowDto),
  meta: z.object({
    limit: z.number().int(),
    nextCursor: z.string().nullable(),
  }),
});

/** Response for `GET /escrow/holding-duration`: one entry per terminal outcome,
 * always both `RELEASED` and `REFUNDED`. Durations are in whole seconds, and
 * `minSeconds`, `maxSeconds` and `averageSeconds` are `null` when `count` is 0.
 * Still-open balances are never included. */
const holdingDurationDto = z.object({
  outcome: z.enum(['RELEASED', 'REFUNDED']),
  count: z.number().int().nonnegative(),
  minSeconds: z.number().int().nonnegative().nullable(),
  maxSeconds: z.number().int().nonnegative().nullable(),
  averageSeconds: z.number().nonnegative().nullable(),
});

export const holdingDurationResponseSchema = z.object({ data: z.array(holdingDurationDto) });

/**
 * Query for `GET /escrow/unfunded-deliveries`.
 *
 * `limit` is an integer from 1 to 200 (default 50). `after` is the
 * `nextCursor` from the previous page, a decimal chain delivery ID; omit it
 * for the first page. Results are ascending by chain delivery ID.
 */
export const unfundedDeliveriesQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int('limit must be an integer')
    .min(1, 'limit must be at least 1')
    .max(200, 'limit must be at most 200')
    .optional()
    .describe('Page size, 1 to 200. Defaults to 50.'),
  after: z
    .string()
    .regex(/^\d+$/, 'after must be a non-negative integer string')
    .max(128, 'after must be at most 128 characters')
    .optional()
    .describe('Return IDs greater than this chain delivery ID (the previous nextCursor).'),
});

/** Chain delivery IDs with a delivery but no escrow. `nextCursor` is the last
 * ID on this page when more follow, otherwise `null`. */
export const unfundedDeliveriesResponseSchema = z.object({
  data: z.array(z.string()),
  meta: z.object({
    limit: z.number().int(),
    nextCursor: z.string().nullable(),
  }),
});

