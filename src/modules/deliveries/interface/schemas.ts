import { z } from 'zod';

/** Stellar (Soroban) public key: 'G' + 55 base32 characters. */
const stellarAddress = z.string().regex(/^G[A-Z2-7]{55}$/, 'Not a valid Stellar public key');
const chainDeliveryId = z.string().regex(/^\d+$/, 'Must be a non-negative integer string');
const cargoCategory = z.enum(['DOCUMENTS', 'ELECTRONICS', 'PERISHABLES', 'CLOTHING', 'GENERAL']);
const deliveryStatus = z.enum([
  'PENDING',
  'ACTIVE',
  'IN_TRANSIT',
  'DELIVERED',
  'DISPUTED',
  'CANCELLED',
]);

/**
 * Maximum length for a base64-encoded XDR envelope. Soroban transaction
 * envelopes are well under this bound; the limit guards against oversized
 * payloads causing resource exhaustion or DB string truncation.
 */
const MAX_XDR_LENGTH = 100_000;

const deliveryDto = z.object({
  id: z.string().uuid(),
  chainDeliveryId: z.string(),
  senderAddress: z.string(),
  recipientAddress: z.string().max(56),
  driverAddress: z.string().max(256).nullable(),
  status: deliveryStatus,
  origin: z.string().max(256),
  destination: z.string().max(256),
  cargoCategory,
  weightGrams: z.number().int(),
  fragile: z.boolean(),
  createdAtChain: z.string().datetime(),
  transitStartedAt: z.string().datetime().nullable(),
  deliveredAt: z.string().datetime().nullable(),
});

/**
 * Read filters for `GET /deliveries`.
 *
 * All four filters are optional and combine as an intersection (AND): a
 * delivery is returned only when it matches every supplied filter. Omitted
 * filters impose no constraint. `status` must be one of the exact enum values
 * above (`PENDING`, `ACTIVE`, `IN_TRANSIT`, `DELIVERED`, `DISPUTED`,
 * `CANCELLED`); the three address filters must be valid Stellar public keys.
 *
 * A successful query that matches nothing is not an error: the endpoint
 * responds `200` with `{ "data": [] }`. The `404` response is reserved for
 * `GET /deliveries/:chainDeliveryId` when a single unknown ID is requested.
 *
 * Example — combined filters (intersection):
 *   GET /deliveries?senderAddress=G...&status=IN_TRANSIT
 *   -> 200 { "data": [ ...deliveries matching BOTH filters... ] }
 *
 * Example — no matches:
 *   GET /deliveries?driverAddress=G...&status=DELIVERED
 *   -> 200 { "data": [] }
 */
export const listDeliveriesQuerySchema = z.object({
  senderAddress: stellarAddress.optional(),
  recipientAddress: stellarAddress.optional(),
  driverAddress: stellarAddress.optional(),
  status: deliveryStatus.optional(),
});
export const listDeliveriesResponseSchema = z.object({ data: z.array(deliveryDto) });

/**
 * `GET /deliveries/data-quality/timestamp-conflicts` (ADMIN only).
 *
 * Each entry is one delivery with milestone timestamps out of order.
 * `fields` names the two timestamps in the order they must occur (earlier
 * first); the stored values have that order reversed, e.g.
 * `["createdAtChain", "transitStartedAt"]` means the transit start is earlier
 * than the creation time. A clean dataset returns `{ "data": [] }`.
 *
 * Errors: `401 UNAUTHORIZED` without a valid bearer token, `403 FORBIDDEN`
 * for non-admin callers.
 */
export const timestampConflictDto = z.object({
  chainDeliveryId: z.string(),
  fields: z.tuple([
    z.enum(['createdAtChain', 'transitStartedAt', 'deliveredAt']),
    z.enum(['createdAtChain', 'transitStartedAt', 'deliveredAt']),
  ]),
});
export const timestampConflictsResponseSchema = z.object({ data: z.array(timestampConflictDto) });

/**
 * `GET /deliveries/stats/delivered-weight-by-category`.
 *
 * One entry per cargo category, always all five, in a fixed order. Only
 * `DELIVERED` shipments count. `deliveredWeightGrams` is a decimal string
 * because the sum can exceed the safe integer range, and `shipmentCount` is
 * the number of delivered shipments in that category. Categories with no
 * deliveries report `"0"` and `0`.
 *
 * Errors: `401 UNAUTHORIZED` without a valid bearer token.
 */
export const deliveredWeightByCategoryDto = z.object({
  cargoCategory,
  deliveredWeightGrams: z.string().regex(/^\d+$/),
  shipmentCount: z.number().int().nonnegative(),
});
export const deliveredWeightByCategoryResponseSchema = z.object({
  data: z.array(deliveredWeightByCategoryDto),
});

/** Upper bound on IDs per `POST /deliveries/lookup` call. */
export const MAX_DELIVERY_LOOKUP_IDS = 50;

/**
 * `POST /deliveries/lookup` body: between 1 and 50 chain delivery IDs as
 * decimal strings. Duplicates are allowed and each one gets its own result.
 */
export const lookupDeliveriesBodySchema = z.object({
  chainDeliveryIds: z.array(chainDeliveryId).min(1).max(MAX_DELIVERY_LOOKUP_IDS),
});

/**
 * One result per requested ID, in request order. `delivery` is `null` when no
 * record exists for that ID, so a missing record is an explicit entry instead
 * of an omission.
 *
 * Errors: `400 VALIDATION_ERROR` for an empty list, more than 50 IDs, or a
 * non-numeric ID; `401 UNAUTHORIZED` without a valid bearer token.
 */
export const lookupDeliveriesResponseSchema = z.object({
  data: z.array(
    z.object({
      chainDeliveryId: z.string(),
      delivery: deliveryDto.nullable(),
    }),
  ),
});

export const deliveryIdParamsSchema = z.object({ chainDeliveryId });
export const getDeliveryResponseSchema = z.object({ data: deliveryDto });

export const transactionResponseSchema = z.object({
  data: z.object({ xdr: z.string().max(MAX_XDR_LENGTH) }),
});

export const createDeliveryBodySchema = z
  .object({
    senderAddress: stellarAddress,
    recipientAddress: stellarAddress,
    origin: z.string().min(1).max(256),
    destination: z.string().min(1).max(256),
    cargoCategory,
    weightGrams: z.number().int().positive(),
    fragile: z.boolean(),
    estimatedDelivery: z.string().datetime(),
  })
  // A delivery whose destination equals its origin is nonsensical: it locks
  // escrow funds and clutters courier dispatch boards for a trip that goes
  // nowhere (issue #377). Compared case/whitespace-insensitively so
  // "Warehouse A" vs "warehouse a " doesn't slip through.
  .refine((data) => data.origin.trim().toLowerCase() !== data.destination.trim().toLowerCase(), {
    message: 'Destination must differ from origin',
    path: ['destination'],
  })
  // Same class of nonsense for the on-chain parties: sending a package from
  // yourself to yourself. Address case is canonicalized by StrKey, but
  // compare case-insensitively anyway so validation never depends on how the
  // client happened to casing it.
  .refine((data) => data.senderAddress.toLowerCase() !== data.recipientAddress.toLowerCase(), {
    message: 'Recipient address must differ from sender address',
    path: ['recipientAddress'],
  });

export const assignDriverBodySchema = z.object({
  callerAddress: stellarAddress,
  chainDeliveryId,
  driverAddress: stellarAddress,
});

export const markInTransitBodySchema = z.object({
  driverAddress: stellarAddress,
  chainDeliveryId,
});

export const confirmDeliveryBodySchema = z.object({
  recipientAddress: stellarAddress,
  chainDeliveryId,
});

export const cancelDeliveryBodySchema = z.object({
  senderAddress: stellarAddress,
  chainDeliveryId,
});

export const raiseDisputeBodySchema = z.object({
  callerAddress: stellarAddress,
  chainDeliveryId,
});
