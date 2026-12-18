import { z } from 'zod';

/** Stellar (Soroban) public key: 'G' + 55 base32 characters. */
const stellarAddress = z.string().regex(/^G[A-Z2-7]{55}$/, 'Not a valid Stellar public key');

/** Maximum length for a challenge string (bounded to prevent oversized payloads). */
const MAX_CHALLENGE_LENGTH = 512;

/** Matches the `default_origin` column (VARCHAR(200)). */
const MAX_DEFAULT_ORIGIN_LENGTH = 200;

const walletDto = z.object({
  id: z.string().uuid(),
  address: z.string(),
  isPrimary: z.boolean(),
  label: z.string().max(64).nullable().describe("Private wallet label, at most 64 characters; whitespace-only input clears it."),
  verifiedAt: z.string().datetime().nullable(),
});

export const profileResponseSchema = z.object({
  data: z.object({
    id: z.string().uuid(),
    email: z.string().max(254),
    role: z.string(),
    emailVerifiedAt: z.string().datetime().nullable(),
    defaultOrigin: z.string().nullable(),
    createdAt: z.string().datetime(),
    wallets: z.array(walletDto),
  }),
});

/** `origin: null` clears the preference; a string must be non-blank after trimming. */
export const setDefaultOriginBodySchema = z.object({
  origin: z.string().trim().min(1).max(MAX_DEFAULT_ORIGIN_LENGTH).nullable(),
});
export const defaultOriginResponseSchema = z.object({
  data: z.object({ defaultOrigin: z.string().nullable() }),
});

export const requestChallengeBodySchema = z.object({
  address: stellarAddress,
});
export const requestChallengeResponseSchema = z.object({
  data: z.object({ challenge: z.string() }),
});

export const confirmWalletBodySchema = z.object({
  address: stellarAddress,
  challenge: z.string().min(1).max(MAX_CHALLENGE_LENGTH),
  signature: z.string().min(1),
});
export const walletResponseSchema = z.object({ data: walletDto });

export const listWalletsResponseSchema = z.object({ data: z.array(walletDto) });

export const walletLabelBodySchema = z.object({ label: z.string().max(64).nullable() });

export const walletIdParamsSchema = z.object({ id: z.string().uuid() });

export const walletLinkHistoryResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.string().uuid(),
      walletId: z.string().uuid(),
      address: z.string(),
      action: z.enum(['LINKED', 'UNLINKED']),
      occurredAt: z.string().datetime(),
    }),
  ),
});

export const emptyDataResponseSchema = z.object({ data: z.object({}) });

/**
 * Private address book entry. Saving one does not prove the caller controls
 * `address` and does not link it to the account's wallets. The same address
 * may appear in several users' address books.
 */
export const createRecipientBodySchema = z.object({
  label: z.string().trim().min(1).max(64),
  address: stellarAddress,
});

const recipientDto = z.object({
  id: z.string().uuid(),
  label: z.string(),
  address: z.string(),
  createdAt: z.string().datetime(),
});

export const recipientResponseSchema = z.object({ data: recipientDto });

export const listRecipientsResponseSchema = z.object({ data: z.array(recipientDto) });
