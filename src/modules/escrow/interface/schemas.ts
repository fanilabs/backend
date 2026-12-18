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

/**
 * `GET /escrow/liabilities`: outstanding principal per token.
 *
 * `lockedAmount` is principal in `LOCKED` escrows and `disputedAmount` is
 * principal in `PAUSED` escrows (frozen by a raised dispute). Both are exact
 * decimal strings in the token's smallest unit, which can exceed the safe
 * integer range. Entries are sorted by `token`. Tokens with no outstanding
 * escrow are omitted. Totals are never summed across tokens.
 *
 * Errors: `401 UNAUTHORIZED` without a valid bearer token.
 */
export const tokenLiabilityDto = z.object({
  token: z.string(),
  lockedAmount: z.string().regex(/^\d+$/),
  disputedAmount: z.string().regex(/^\d+$/),
});
export const escrowLiabilitiesResponseSchema = z.object({
  data: z.array(tokenLiabilityDto),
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

export const reviewQuerySchema = z.object({}).strict();

export const missingSettlementTimestampsResponseSchema = z.object({
  data: z.array(z.object({
    chainDeliveryId,
    missingTimestamp: z.enum(['releasedAt', 'refundedAt']),
  })),
});
