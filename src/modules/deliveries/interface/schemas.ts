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
 * `GET /deliveries/analytics/corridors`: one entry per ordered
 * origin -> destination pair that has at least one delivery. Direction is
 * significant: `Lagos -> Accra` and `Accra -> Lagos` are separate corridors.
 *
 * Example:
 *   GET /deliveries/analytics/corridors
 *   -> 200 { "data": [ { "origin": "Accra", "destination": "Lagos", "count": 3 },
 *                      { "origin": "Lagos", "destination": "Accra", "count": 5 } ] }
 *
 * An empty dataset responds `200` with `{ "data": [] }`.
 */
export const routeCorridorsResponseSchema = z.object({
  data: z.array(
    z.object({
      origin: z.string().max(256),
      destination: z.string().max(256),
      count: z.number().int().nonnegative(),
    }),
  ),
});

/**
 * `GET /deliveries/analytics/inbound?recipientAddress=G...`: inbound delivery
 * counts for one recipient wallet, grouped by status. Only deliveries where
 * the wallet is the recipient are counted; deliveries where it is only the
 * sender are excluded. Every status key is always present.
 *
 * Example:
 *   GET /deliveries/analytics/inbound?recipientAddress=G...
 *   -> 200 { "data": { "recipientAddress": "G...",
 *                      "counts": { "PENDING": 1, "ACTIVE": 0, "IN_TRANSIT": 2,
 *                                  "DELIVERED": 4, "DISPUTED": 0, "CANCELLED": 0 } } }
 *
 * A wallet with no inbound deliveries returns all counts as `0` with `200`.
 * A missing or malformed `recipientAddress` returns `400 VALIDATION_ERROR`.
 */
export const inboundSummaryQuerySchema = z.object({ recipientAddress: stellarAddress });
export const inboundSummaryResponseSchema = z.object({
  data: z.object({
    recipientAddress: stellarAddress,
    counts: z.object({
      PENDING: z.number().int().nonnegative(),
      ACTIVE: z.number().int().nonnegative(),
      IN_TRANSIT: z.number().int().nonnegative(),
      DELIVERED: z.number().int().nonnegative(),
      DISPUTED: z.number().int().nonnegative(),
      CANCELLED: z.number().int().nonnegative(),
    }),
  }),
});

/**
 * `GET /deliveries/analytics/transit-durations`: median and 90th-percentile
 * time from `transitStartedAt` to `deliveredAt`, across completed trips only.
 * Durations are in milliseconds. `sampleSize` is the number of trips used, so
 * clients can judge how much weight the percentiles carry.
 *
 * Example:
 *   GET /deliveries/analytics/transit-durations
 *   -> 200 { "data": { "sampleSize": 4, "medianMs": 5400000, "p90Ms": 16200000 } }
 *
 * With no completed trips: 200 { "data": { "sampleSize": 0, "medianMs": null, "p90Ms": null } }
 */
export const transitDurationsResponseSchema = z.object({
  data: z.object({
    sampleSize: z.number().int().nonnegative(),
    medianMs: z.number().int().nonnegative().nullable(),
    p90Ms: z.number().int().nonnegative().nullable(),
  }),
});

/**
 * `GET /deliveries/analytics/sender-cohorts`: senders grouped by the UTC month
 * of their first shipment. Each sender reports `subsequentActiveMonths`, the
 * number of later calendar months in which they shipped again. Multiple
 * shipments by one sender within one month count once.
 *
 * Example:
 *   GET /deliveries/analytics/sender-cohorts
 *   -> 200 { "data": [
 *        { "firstShipmentMonth": "2026-01", "senderCount": 2,
 *          "senders": [
 *            { "senderAddress": "G...A", "subsequentActiveMonths": 0 },
 *            { "senderAddress": "G...B", "subsequentActiveMonths": 2 } ] } ] }
 *
 * An empty dataset responds `200` with `{ "data": [] }`.
 */
export const senderCohortsResponseSchema = z.object({
  data: z.array(
    z.object({
      firstShipmentMonth: z.string().regex(/^\d{4}-\d{2}$/),
      senderCount: z.number().int().nonnegative(),
      senders: z.array(
        z.object({
          senderAddress: z.string(),
          subsequentActiveMonths: z.number().int().nonnegative(),
        }),
      ),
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
