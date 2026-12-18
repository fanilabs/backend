import { z } from 'zod';

/** Stellar (Soroban) public key: 'G' + 55 base32 characters. */
const stellarAddress = z.string().regex(/^G[A-Z2-7]{55}$/, 'Not a valid Stellar public key');

/** Maximum length for a challenge string (bounded to prevent oversized payloads). */
const MAX_CHALLENGE_LENGTH = 512;

/** Maximum length of a raw language tag, matching the `preferred_language` column. */
const MAX_LANGUAGE_TAG_LENGTH = 35;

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
    /** Canonical BCP 47 tag (e.g. `en-US`), or `null` when no preference is stored. */
    preferredLanguage: z.string().nullable(),
    createdAt: z.string().datetime(),
    wallets: z.array(walletDto),
  }),
});

/**
 * `preferredLanguage` accepts any well-formed BCP 47 tag in any casing or with
 * `_` separators (e.g. `en-us`, `EN_US`); it is stored and returned canonically.
 * `null` clears the preference. Malformed tags are rejected by the use case
 * with `400 VALIDATION_ERROR`.
 */
export const setPreferredLanguageBodySchema = z.object({
  preferredLanguage: z.string().trim().min(1).max(MAX_LANGUAGE_TAG_LENGTH).nullable(),
});
export const preferredLanguageResponseSchema = z.object({
  data: z.object({ preferredLanguage: z.string().nullable() }),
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

export const emptyDataResponseSchema = z.object({ data: z.object({}) });
