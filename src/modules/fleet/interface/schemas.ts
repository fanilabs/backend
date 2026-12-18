import { z } from 'zod';
import { chainId } from '../../../shared/validation/chain-id.js';
import { stellarAddress } from '../../../shared/validation/stellar-address.js';

export { transactionResponseSchema } from '../../../shared/validation/transaction-response.js';

const chainFleetId = chainId.max(20, 'Must be no more than 20 digits');
const fleetDriverStatus = z.enum(['PENDING', 'ACTIVE']);

/**
 * Upper bound for blockchain address strings. Stellar addresses are 56
 * characters, but a generous bound keeps other chain formats valid while
 * still rejecting oversized payloads that could exhaust resources or
 * overflow database columns.
 */
const MAX_ADDRESS_LENGTH = 128;

const fleetDriverDto = z.object({
  id: z.string().uuid(),
  driverAddress: z.string(),
  status: fleetDriverStatus,
  invitedAt: z.string().datetime(),
  acceptedAt: z.string().datetime().nullable(),
  removedAt: z.string().datetime().nullable(),
});

const fleetDto = z.object({
  id: z.string().uuid(),
  chainFleetId: z.string(),
  ownerAddress: z.string().max(MAX_ADDRESS_LENGTH),
  treasuryAddress: z.string().max(MAX_ADDRESS_LENGTH),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  drivers: z.array(fleetDriverDto),
  totalActiveDrivers: z.number().int(),
});

const fleetPaginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const ownerFleetQuerySchema = fleetPaginationSchema.extend({
  ownerAddress: stellarAddress,
});

export const treasuryFleetQuerySchema = fleetPaginationSchema.extend({
  treasuryAddress: stellarAddress,
});

export const fleetLookupResponseSchema = z.object({
  data: z.array(fleetDto.omit({ drivers: true, totalActiveDrivers: true })),
  meta: z.object({ page: z.number().int(), limit: z.number().int() }),
});

const fleetErrorSchema = (code: string, description: string) => z.object({
  error: z.object({ code: z.literal(code), message: z.string(), details: z.unknown().optional() }),
  requestId: z.string(),
}).describe(description);

export const fleetValidationErrorSchema = fleetErrorSchema('VALIDATION_ERROR', 'Invalid request');
export const fleetUnauthorizedSchema = fleetErrorSchema('UNAUTHORIZED', 'Authentication required');

export const fleetNotFoundSchema = fleetErrorSchema('FLEET_NOT_FOUND', 'Fleet not found');

export const indexedFleetIdParamsSchema = z.object({
  chainFleetId: chainFleetId.refine(
    (id) => /^\d{1,20}$/.test(id) && BigInt(id) <= 9_223_372_036_854_775_807n,
    'Must fit in a signed 64-bit integer',
  ),
});

export const invitationLatencyResponseSchema = z.object({
  data: z.object({
    count: z.number().int().nonnegative(),
    averageMs: z.number().nullable(),
    minMs: z.number().int().nullable(),
    maxMs: z.number().int().nullable(),
  }),
});

export const membershipRosterResponseSchema = z.string()
  .describe('CSV with driverAddress and status columns, including a header row.');

export const fleetIdParamsSchema = z.object({ chainFleetId });

/**
 * `includeRemoved` defaults to `false` so `GET /fleets/:chainFleetId`
 * returns current members only — the `removedAt === null` filter
 * `FleetDriver`'s own doc comment says every caller must otherwise
 * reimplement. `z.coerce.boolean()` isn't used here: it treats *any*
 * non-empty query string (including the literal `"false"`) as `true`, which
 * would make `?includeRemoved=false` a no-op — this explicit `enum` +
 * `transform` avoids that trap.
 */
export const getFleetQuerySchema = z.object({
  includeRemoved: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((value) => value === 'true'),
  driverLimit: z.coerce.number().int().positive().max(500).optional().default(100),
});
export const getFleetResponseSchema = z.object({ data: fleetDto });

export const sharedFleetDriversParamsSchema = z.object({
  chainFleetId,
  otherChainFleetId: chainFleetId,
});
export const sharedFleetDriversResponseSchema = z.object({
  data: z.object({
    driverAddresses: z.array(z.string().max(MAX_ADDRESS_LENGTH)),
    totalSharedDrivers: z.number().int(),
  }),
});

export const fleetInvitationCohortsResponseSchema = z.object({
  data: z.object({
    cohorts: z.array(
      z.object({
        month: z.string().regex(/^\d{4}-\d{2}$/),
        invitedCount: z.number().int(),
        acceptedCount: z.number().int(),
      }),
    ),
  }),
});

export const listFleetsWithoutActiveDriversQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

const fleetSummaryDto = z.object({
  id: z.string().uuid(),
  chainFleetId: z.string(),
  ownerAddress: z.string().max(MAX_ADDRESS_LENGTH),
  treasuryAddress: z.string().max(MAX_ADDRESS_LENGTH),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const listFleetsWithoutActiveDriversResponseSchema = z.object({
  data: z.array(fleetSummaryDto),
  meta: z.object({
    limit: z.number().int(),
    offset: z.number().int(),
    totalCount: z.number().int(),
  }),
});

export const fleetDriverTierMixResponseSchema = z.object({
  data: z.object({
    totalActiveDrivers: z.number().int(),
    tiers: z.object({
      BRONZE: z.number().int(),
      SILVER: z.number().int(),
      GOLD: z.number().int(),
    }),
    missingProfiles: z.number().int(),
  }),
});

export const payoutAddressParamsSchema = z.object({ chainFleetId, driverAddress: stellarAddress });
export const payoutAddressResponseSchema = z.object({
  data: z.object({ payoutAddress: z.string().max(MAX_ADDRESS_LENGTH) }),
});

export const registerFleetBodySchema = z.object({
  ownerAddress: stellarAddress,
  treasuryAddress: stellarAddress,
});

export const updateFleetTreasuryBodySchema = z.object({
  ownerAddress: stellarAddress,
  chainFleetId,
  treasuryAddress: stellarAddress,
});

export const addDriverToFleetBodySchema = z
  .object({
    callerAddress: stellarAddress,
    chainFleetId,
    driverAddress: stellarAddress,
  })
  .refine((data) => data.callerAddress !== data.driverAddress, {
    message: 'Driver address cannot be the same as caller address',
    path: ['driverAddress'],
  });

export const acceptFleetInviteBodySchema = z.object({
  chainFleetId,
  driverAddress: stellarAddress,
});

export const removeDriverFromFleetBodySchema = z.object({
  callerAddress: stellarAddress,
  chainFleetId,
  driverAddress: stellarAddress,
});
