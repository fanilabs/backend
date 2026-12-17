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

export const disputedBalancesResponseSchema = z.object({
  data: z.array(
    z.object({
      /** `null` when the dispute has no resolvable initiating wallet. */
      disputedBy: z.string().nullable(),
      token: z.string(),
      disputedAmount: z.string().max(100),
      disputedCount: z.number().int(),
    }),
  ),
});

export const walletParamsSchema = z.object({ address: stellarAddress });

export const walletStatementResponseSchema = z.object({
  data: z.array(
    z.object({
      chainDeliveryId: z.string(),
      token: z.string(),
      amount: z.string().max(100),
      status: escrowStatus,
      createdAtChain: z.string().datetime(),
      roles: z.array(z.enum(['SENDER', 'RECIPIENT', 'DRIVER'])).min(1),
    }),
  ),
});

const MAX_AMOUNT_BANDS = 50;
const bandAmount = z.string().regex(/^\d+$/, 'Must be a non-negative integer string');

const amountBandSchema = z.object({
  lower: bandAmount,
  /** Omit or send `null` for an unbounded upper edge. */
  upper: bandAmount.nullable().optional(),
});

export const amountBandsBodySchema = z
  .object({
    token: tokenAddress,
    bands: z.array(amountBandSchema).min(1).max(MAX_AMOUNT_BANDS),
  })
  .superRefine((body, ctx) => {
    // Zod runs this refinement even when a field-level regex already failed,
    // so skip any band whose amounts are not digit strings instead of calling
    // BigInt on them (which would throw and surface as a 500).
    const isAmount = (value: string | null | undefined): value is string =>
      typeof value === 'string' && /^\d+$/.test(value);
    if (!body.bands.every((band) => isAmount(band.lower) && (band.upper == null || isAmount(band.upper)))) {
      return;
    }
    const parsed = body.bands.map((band, index) => {
      const lower = BigInt(band.lower);
      const upper = band.upper === undefined || band.upper === null ? null : BigInt(band.upper);
      if (upper !== null && upper <= lower) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bands', index],
          message: 'upper must be greater than lower',
        });
      }
      return { index, lower, upper };
    });
    // Lower-inclusive, upper-exclusive: [a, b) and [b, c) are adjacent, not
    // overlapping. Overlap means a band's upper edge extends past the next
    // band's lower edge, or a band is unbounded above while another follows.
    const sorted = parsed.slice().sort((a, b) => (a.lower < b.lower ? -1 : a.lower > b.lower ? 1 : 0));
    for (let i = 0; i + 1 < sorted.length; i += 1) {
      const current = sorted[i];
      const next = sorted[i + 1];
      const overlaps = current.upper === null || current.upper > next.lower;
      if (overlaps) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bands', next.index],
          message: 'bands must not overlap',
        });
      }
    }
  });

export const amountBandCountsResponseSchema = z.object({
  data: z.array(
    z.object({
      lower: z.string(),
      upper: z.string().nullable(),
      count: z.number().int(),
    }),
  ),
});

const MAX_NET_FUNDING_SPAN_DAYS = 366;
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be a YYYY-MM-DD date')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
  }, 'Not a real calendar date');

export const netFundingQuerySchema = z
  .object({
    from: isoDate,
    to: isoDate,
    token: tokenAddress.optional(),
  })
  .superRefine((query, ctx) => {
    // Skip the range check when either date already failed its own validation.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(query.from) || !/^\d{4}-\d{2}-\d{2}$/.test(query.to)) return;
    const fromMs = Date.parse(`${query.from}T00:00:00.000Z`);
    const toMs = Date.parse(`${query.to}T00:00:00.000Z`);
    if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return;
    if (toMs < fromMs) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to'],
        message: 'to must be on or after from',
      });
    } else if ((toMs - fromMs) / (24 * 60 * 60 * 1000) + 1 > MAX_NET_FUNDING_SPAN_DAYS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to'],
        message: `date range must be at most ${MAX_NET_FUNDING_SPAN_DAYS} days`,
      });
    }
  });

export const netFundingResponseSchema = z.object({
  data: z.array(
    z.object({
      date: z.string(),
      token: z.string(),
      enteredAmount: z.string().max(100),
      exitedAmount: z.string().max(100),
      netAmount: z.string().max(101),
    }),
  ),
});
