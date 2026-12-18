import { z } from 'zod';

const email = z.string().trim().toLowerCase().email();
const role = z.enum(['CUSTOMER', 'COURIER', 'FLEET_MANAGER', 'ADMIN']);
// bcrypt truncates silently beyond 72 *bytes* (not characters — see the
// bcrypt package README). Zod's `.max()` counts UTF-16 code units, so a
// password with multi-byte UTF-8 characters (emoji, many non-Latin scripts)
// can sit under a 72-character limit while still exceeding 72 bytes and
// being silently truncated. Enforce the real byte boundary instead.
const isWithinPasswordByteLimit = (value: string) => Buffer.byteLength(value, 'utf8') <= 72;
const passwordByteLimitMessage = 'Password must be at most 72 bytes long';
const password = z
  .string()
  .min(8)
  .refine(isWithinPasswordByteLimit, { message: passwordByteLimitMessage });
const loginPassword = z
  .string()
  .min(1)
  .refine(isWithinPasswordByteLimit, { message: passwordByteLimitMessage });

// JWTs are compact but can grow with additional claims; 2048 characters is a
// safe upper bound that still rejects oversized payloads.
const token = z.string().max(2048);

// Opaque tokens (refresh, email verification, password reset) are bounded to
// the same safe upper limit to reject oversized payloads.
const opaqueToken = z.string().min(1).max(2048);

export const registerBodySchema = z.object({
  email,
  password,
});
export const registerResponseSchema = z.object({
  data: z.object({ userId: z.string().uuid() }),
});

export const loginBodySchema = z.object({
  email,
  password: loginPassword,
});
export const loginResponseSchema = z.object({
  data: z.object({
    accessToken: token,
    refreshToken: token,
    user: z.object({
      id: z.string().uuid(),
      email: z.string().max(254),
      role,
      emailVerifiedAt: z.string().datetime().nullable(),
    }),
  }),
});

export const refreshBodySchema = z.object({
  refreshToken: opaqueToken,
});
export const refreshResponseSchema = z.object({
  data: z.object({ accessToken: token, refreshToken: token }),
});

export const logoutBodySchema = z.object({
  refreshToken: opaqueToken,
});

export const verifyEmailBodySchema = z.object({
  token: opaqueToken,
});

export const requestPasswordResetBodySchema = z.object({
  email,
});

export const resetPasswordBodySchema = z.object({
  token: opaqueToken,
  newPassword: password,
});

export const emptyDataResponseSchema = z.object({
  data: z.object({}),
});

// Machine credentials (issue #842). Scopes are `resource[:action]`-style
// identifiers; the set is free-form until a resource route consumes them.
const serviceCredentialName = z.string().trim().min(1).max(100);
const serviceCredentialScope = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z][a-z0-9_-]*(:[a-z][a-z0-9_-]*)*$/, {
    message: 'Scope must be lowercase segments separated by ":"',
  });
const serviceCredentialScopes = z
  .array(serviceCredentialScope)
  .min(1)
  .max(20)
  .refine((scopes) => new Set(scopes).size === scopes.length, {
    message: 'Scopes must be unique',
  });

export const issueServiceCredentialBodySchema = z.object({
  name: serviceCredentialName,
  scopes: serviceCredentialScopes,
  /** Must be in the future and at most 365 days out (enforced by the use case). */
  expiresAt: z.string().datetime(),
});
export const issueServiceCredentialResponseSchema = z.object({
  data: z.object({
    id: z.string().uuid(),
    name: serviceCredentialName,
    scopes: serviceCredentialScopes,
    expiresAt: z.string().datetime(),
    /** Shown only in this response; it cannot be retrieved later. */
    token: z.string().min(1).max(2048),
  }),
});

export const serviceCredentialIdParamsSchema = z.object({ id: z.string().uuid() });

export const authenticateServiceCredentialBodySchema = z.object({
  credential: opaqueToken,
});
export const authenticateServiceCredentialResponseSchema = z.object({
  data: z.object({
    id: z.string().uuid(),
    name: serviceCredentialName,
    scopes: serviceCredentialScopes,
    expiresAt: z.string().datetime(),
  }),
});
