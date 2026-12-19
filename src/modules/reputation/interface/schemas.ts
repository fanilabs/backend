import { z } from 'zod';
import { stellarAddress } from '../../../shared/validation/stellar-address.js';

export { transactionResponseSchema } from '../../../shared/validation/transaction-response.js';

const driverTier = z.enum(['BRONZE', 'SILVER', 'GOLD']);

const driverProfileDto = z.object({
  id: z.string().uuid(),
  address: z.string(),
  reputationScore: z.number().int(),
  tier: driverTier.describe(
    'Driver tier derived from the reputation score (BRONZE, SILVER or GOLD).',
  ),
  kycVerified: z
    .boolean()
    .describe('Whether the driver has passed KYC verification.'),
  deliveriesCompleted: z
    .number()
    .int()
    .describe(
      'Canonical completed-delivery count. This is the identity-reputation source of truth and should be used for product decisions.',
    ),
  legacyDeliveriesCompleted: z
    .number()
    .int()
    .describe(
      'Completed-delivery count read from the separate legacy source. It can differ from deliveriesCompleted; see docs/DATABASE.md for the rationale. Do not use it for product decisions.',
    ),
  registeredAt: z
    .string()
    .datetime()
    .describe('ISO-8601 timestamp of when the driver profile was registered.'),
});

export const driverAddressParamsSchema = z.object({ address: stellarAddress });
export const getDriverProfileResponseSchema = z.object({ data: driverProfileDto });

const driverScorePercentileDto = z.object({
  address: z.string(),
  reputationScore: z.number().int(),
  percentile: z
    .number()
    .gt(0)
    .max(1)
    .describe(
      'Fraction of registered drivers whose reputationScore is at or below the score of the requested driver, from above 0 to 1. Drivers with equal scores receive the same value.',
    ),
});
export const getDriverScorePercentileResponseSchema = z.object({
  data: driverScorePercentileDto,
});

export const registerDriverBodySchema = z.object({
  driverAddress: stellarAddress,
});

export const updateDriverKycStatusBodySchema = z.object({
  adminAddress: stellarAddress,
  driverAddress: stellarAddress,
  kycVerified: z.boolean(),
});

/** Two addresses to compare; both are required and validated independently. */
export const compareDriverProfilesQuerySchema = z.object({
  left: stellarAddress.describe('Stellar public key of the first driver to compare.'),
  right: stellarAddress.describe('Stellar public key of the second driver to compare.'),
});

const driverComparisonSideDto = z.object({
  address: z.string().describe('The address as supplied in the request.'),
  profile: driverProfileDto
    .pick({
      reputationScore: true,
      tier: true,
      kycVerified: true,
      deliveriesCompleted: true,
      legacyDeliveriesCompleted: true,
    })
    .nullable()
    .describe(
      'Aligned comparison values for this address, or null when no driver profile is registered for it. Missing profiles are reported per address and do not fail the request.',
    ),
});

export const compareDriverProfilesResponseSchema = z.object({
  data: z.object({
    left: driverComparisonSideDto,
    right: driverComparisonSideDto,
  }),
});

/** Address cursor, ascending address order; default page size 20, maximum 100. */
export const listDriverProfilesQuerySchema = z.object({
  cursor: stellarAddress.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  tier: driverTier.optional(),
});
const driverRegistrationMonthDto = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .describe('UTC calendar month of registeredAt, formatted YYYY-MM.'),
  count: z
    .number()
    .int()
    .nonnegative()
    .describe('Number of driver profiles whose registeredAt falls in this UTC month.'),
});

/** No request inputs: the trend covers every driver profile. Months with no registrations are omitted. */
export const driverRegistrationTrendsResponseSchema = z.object({
  data: z.object({ items: z.array(driverRegistrationMonthDto) }),
});

export const listDriverProfilesResponseSchema = z.object({ data: z.object({ items: z.array(driverProfileDto), nextCursor: stellarAddress.nullable() }) });

/**
 * Drivers with zero canonical completions (`deliveriesCompleted = 0`), oldest
 * registration first (`registeredAt` ascending, address as tie-break). A nonzero
 * `legacyDeliveriesCompleted` does not exclude a driver. Cursor is the address
 * of the last item on the previous page; default page size 20, maximum 100.
 */
export const listDriversAwaitingFirstDeliveryQuerySchema = z.object({
  cursor: stellarAddress.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
