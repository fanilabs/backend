import { z } from 'zod';

/** Stellar (Soroban) public key: 'G' + 55 base32 characters. */
const stellarAddress = z.string().regex(/^G[A-Z2-7]{55}$/, 'Not a valid Stellar public key');

/** Maximum length for a challenge string (bounded to prevent oversized payloads). */
const MAX_CHALLENGE_LENGTH = 512;

/**
 * Canonical IANA zone names reported by the runtime, plus `UTC` (which
 * `supportedValuesOf` may omit). Aliases such as `US/Pacific` are rejected so
 * that the stored value is exactly the canonical name the client sent.
 */
const IANA_TIME_ZONES: ReadonlySet<string> = new Set([
  ...Intl.supportedValuesOf('timeZone'),
  'UTC',
]);

/** IANA time zone name, e.g. `America/New_York`. Stored and returned verbatim. */
const ianaTimezone = z
  .string()
  .max(64)
  .refine((value) => IANA_TIME_ZONES.has(value), 'Not a recognised IANA time zone name');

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
    // Response side is deliberately unvalidated against the zone list: a row
    // written earlier must still serialize even if the runtime's tz data changes.
    timezone: z.string().max(64).nullable(),
    createdAt: z.string().datetime(),
    wallets: z.array(walletDto),
  }),
});

export const updateProfileBodySchema = z.object({
  timezone: ianaTimezone,
});
export const updateProfileResponseSchema = z.object({
  data: z.object({
    id: z.string().uuid(),
    timezone: z.string().max(64),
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

export const emptyDataResponseSchema = z.object({ data: z.object({}) });
