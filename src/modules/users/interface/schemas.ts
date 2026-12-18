import { z } from 'zod';

/** Stellar (Soroban) public key: 'G' + 55 base32 characters. */
const stellarAddress = z.string().regex(/^G[A-Z2-7]{55}$/, 'Not a valid Stellar public key');

/** Maximum length for a challenge string (bounded to prevent oversized payloads). */
const MAX_CHALLENGE_LENGTH = 512;

const walletDto = z.object({
  id: z.string().uuid(),
  address: z.string(),
  isPrimary: z.boolean(),
  verifiedAt: z.string().datetime().nullable(),
});

export const profileResponseSchema = z.object({
  data: z.object({
    id: z.string().uuid(),
    email: z.string().max(254),
    role: z.string(),
    emailVerifiedAt: z.string().datetime().nullable(),
    createdAt: z.string().datetime(),
    wallets: z.array(walletDto),
  }),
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
