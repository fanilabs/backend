import { z } from 'zod';
import { chainId } from '../../../shared/validation/chain-id.js';
import { stellarAddress } from '../../../shared/validation/stellar-address.js';

export { transactionResponseSchema } from '../../../shared/validation/transaction-response.js';

const chainDeliveryId = chainId;
export const evidenceHash = z
  .string()
  .max(64)
  .regex(/^[0-9a-fA-F]{64}$/, 'Must be a 64-character hex SHA-256 digest')
  .transform((val) => val.toLowerCase());
const disputeStatus = z.enum(['OPEN', 'RESOLVED_REFUND', 'RESOLVED_PAYOUT', 'SPLIT']);

const allowedEvidenceContentTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'audio/mpeg',
  'video/mp4',
] as const;
const allowedEvidenceContentType = z.enum(allowedEvidenceContentTypes);

export type EvidenceContentType = (typeof allowedEvidenceContentTypes)[number];

/**
 * Magic-byte signatures for each allowed evidence content type. Each entry
 * lists one or more candidate signatures; a file matches the declared type
 * when its header starts with any of them. Signatures are compared against
 * the first 16 bytes of the decoded payload.
 */
const evidenceMagicBytes: Record<EvidenceContentType, readonly (readonly number[])[]> = {
  'image/jpeg': [[0xff, 0xd8, 0xff]],
  'image/png': [[0x89, 0x50, 0x4e, 0x47]],
  'image/webp': [[0x52, 0x49, 0x46, 0x46]], // RIFF....WEBP
  'application/pdf': [[0x25, 0x50, 0x44, 0x46]], // %PDF
  'audio/mpeg': [
    [0x49, 0x44, 0x33], // ID3
    [0xff, 0xfb],
    [0xff, 0xf3],
    [0xff, 0xf2],
  ],
  'video/mp4': [[0x66, 0x74, 0x79, 0x70]], // ftyp (checked at offset 4 below)
};

const MAGIC_BYTE_WINDOW = 16;

function matchesSignature(header: Uint8Array, signature: readonly number[]): boolean {
  if (header.length < signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (header[i] !== signature[i]) return false;
  }
  return true;
}

/**
 * Verifies that the decoded file header matches the declared content type.
 * Returns true when the magic bytes are consistent with `contentType`.
 * MP4 stores its `ftyp` box at offset 4, so that signature is checked there.
 */
export function matchesEvidenceMagicBytes(
  bytes: Uint8Array,
  contentType: EvidenceContentType,
): boolean {
  const header = bytes.subarray(0, MAGIC_BYTE_WINDOW);
  if (contentType === 'video/mp4') {
    return matchesSignature(header.subarray(4), [0x66, 0x74, 0x79, 0x70]);
  }
  return evidenceMagicBytes[contentType].some((signature) => matchesSignature(header, signature));
}

/**
 * Upper bound on the base64-encoded evidence payload accepted by the API.
 * 10 MiB of raw bytes expands to ~13.98 MiB when base64-encoded (4/3
 * overhead), so 14 MiB is the largest base64 string that can still decode
 * to a payload within the intended 10 MiB limit. Bounding the string here
 * prevents clients from sending arbitrarily large bodies that would exhaust
 * memory or overflow the evidence storage column before the decoded-size
 * check ever runs.
 */
export const MAX_BASE64_CONTENT_LENGTH = 14 * 1024 * 1024;

/**
 * Transport-level body limit for the evidence upload route. The JSON body
 * wraps the base64 string in an envelope (uploadedBy, contentType, JSON
 * quoting/escaping), so the raw request body is slightly larger than the
 * base64 string itself. This leaves headroom above
 * MAX_BASE64_CONTENT_LENGTH so that a payload within the schema limit is not
 * rejected by Fastify, while anything larger is refused with HTTP 413 before
 * the full JSON body is buffered into memory.
 */
export const EVIDENCE_UPLOAD_BODY_LIMIT = 15 * 1024 * 1024;

const evidenceDto = z.object({
  id: z.string().uuid(),
  hash: evidenceHash,
  contentType: z.string(),
  uploadedBy: z.string().max(255),
  createdAt: z.string().datetime(),
  /** Submitter-reported collection time, when provided. */
  collectedAt: z.string().datetime().nullable(),
  /** Time provenance: server-recorded submission time (same as createdAt). */
  submittedAt: z.string().datetime(),
  confirmedOnChain: z.boolean(),
});

const disputeDto = z.object({
  id: z.string().uuid(),
  chainDeliveryId: z.string(),
  status: disputeStatus,
  // Tightened to the same Stellar-address shape every request schema
  // already enforces — raisedBy is used as an authorisation subject
  // (downloadEvidence's raiser check), so a malformed value stored by a
  // future bug should fail loudly here at the API boundary rather than
  // being served as if it were a real address.
  raisedBy: stellarAddress,
  raisedAt: z.string().datetime(),
  resolvedBy: stellarAddress.nullable(),
  resolvedAt: z.string().datetime().nullable(),
  senderShareBps: z.number().int().nullable(),
  evidence: z.array(evidenceDto),
});

export const disputeIdParamsSchema = z.object({
  chainDeliveryId: chainDeliveryId.transform((val, ctx) => {
    try {
      return BigInt(val);
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid chain delivery ID',
      });
      return z.NEVER;
    }
  }),
});
export const getDisputeResponseSchema = z.object({ data: disputeDto });

/**
 * One entry in a case's chronological journal. `occurredAt` is the event's
 * own timestamp (opening = `raisedAt`, evidence = `createdAt`, resolution =
 * `resolvedAt`). Events that share a timestamp are ordered opening, then
 * evidence (by evidence id), then resolution.
 */
const caseJournalEventDto = z.discriminatedUnion('type', [
  z.object({ type: z.literal('DISPUTE_OPENED'), occurredAt: z.string().datetime() }),
  z.object({
    type: z.literal('EVIDENCE_SUBMITTED'),
    occurredAt: z.string().datetime(),
    evidenceId: z.string().uuid(),
    hash: evidenceHash,
  }),
  z.object({
    type: z.literal('DISPUTE_RESOLVED'),
    occurredAt: z.string().datetime(),
    status: disputeStatus,
  }),
]);

export const getCaseJournalResponseSchema = z.object({
  data: z.object({
    disputeId: z.string().uuid(),
    chainDeliveryId: z.string(),
    events: z.array(caseJournalEventDto),
  }),
});

/**
 * Admin-only per-resolver report (#778). `averageSenderShareBps` is `null`
 * when a resolver has no observed shares. `missingShareObservationCount`
 * says how many of that resolver's resolved cases are left out of the average.
 */
export const resolverOutcomesResponseSchema = z.object({
  data: z.object({
    resolvers: z.array(
      z.object({
        resolverId: stellarAddress,
        resolutionCount: z.number().int().nonnegative(),
        shareObservationCount: z.number().int().nonnegative(),
        missingShareObservationCount: z.number().int().nonnegative(),
        averageSenderShareBps: z.number().nullable(),
      }),
    ),
  }),
});

/**
 * Evidence manifest for one case (#779). Lists identifiers, hashes, media
 * types and creation times. Storage paths are never included, and a
 * non-admin only receives the items they could download.
 */
export const evidenceOrderQuerySchema = z.object({
  order: z.enum(['asc', 'desc']).default('asc').describe('Chronological (asc) or reverse chronological (desc) by submission time; ties broken by evidence id.'),
});

export const evidenceManifestResponseSchema = z.object({
  data: z.object({
    disputeId: z.string().uuid(),
    chainDeliveryId: z.string(),
    items: z.array(
      z.object({
        evidenceId: z.string().uuid(),
        hash: evidenceHash,
        mediaType: z.string(),
        createdAt: z.string().datetime(),
        collectedAt: z.string().datetime().nullable(),
        submittedAt: z.string().datetime(),
      }),
    ),
  }),
});

export const evidenceHashParamsSchema = z.object({ evidenceHash });

/** Admin-only reuse lookup (#780). One entry per distinct case that holds the hash. */
export const reusedEvidenceHashResponseSchema = z.object({
  data: z.object({
    hash: evidenceHash,
    caseCount: z.number().int().nonnegative(),
    cases: z.array(
      z.object({
        disputeId: z.string().uuid(),
        chainDeliveryId: z.string(),
        status: disputeStatus,
      }),
    ),
  }),
});

export const raiseDisputeBodySchema = z.object({
  callerAddress: stellarAddress,
  chainDeliveryId,
});

export const addEvidenceHashBodySchema = z.object({
  callerAddress: stellarAddress,
  chainDeliveryId,
  evidenceHash,
});

export const resolveDisputeBodySchema = z.object({
  callerAddress: stellarAddress,
  chainDeliveryId,
});

export const resolveDisputeSplitFundsBodySchema = z.object({
  callerAddress: stellarAddress,
  chainDeliveryId,
  senderShareBps: z.number().int().min(0).max(10_000),
});

/**
 * Evidence bytes travel as base64 in a plain JSON body (consistent with the
 * rest of this API — no other module uses multipart) rather than a
 * multipart upload, which keeps this v1 slice's scope to what's already a
 * dependency (Zod + this API's existing JSON envelope) instead of adding a
 * new upload-handling stack.
 */
export function createUploadEvidenceBodySchema(maxBytes: number) {
  return z.object({
    uploadedBy: stellarAddress,
    contentType: allowedEvidenceContentType,
    /** Optional submitter-reported collection time (ISO 8601). Preserved alongside server-recorded submission time (`createdAt`). */
    collectedAt: z.string().datetime({ offset: true }).optional(),
    base64Content: z
      .string()
      .min(1)
      .max(MAX_BASE64_CONTENT_LENGTH)
      .refine(
        (base64) => {
          const decodedLength = Math.ceil((base64.length * 3) / 4);
          return decodedLength <= maxBytes;
        },
        {
          message: `File size exceeds maximum of ${maxBytes} bytes`,
        },
      ),
  });
}

export const uploadEvidenceBodySchema = z.object({
  uploadedBy: stellarAddress,
  contentType: allowedEvidenceContentType,
  collectedAt: z.string().datetime({ offset: true }).optional(),
  base64Content: z.string().min(1).max(MAX_BASE64_CONTENT_LENGTH),
});

export const uploadEvidenceResponseSchema = z.object({
  data: z.object({
    evidenceId: z.string().uuid(),
    hash: evidenceHash,
    createdAt: z.string().datetime(),
    collectedAt: z.string().datetime().nullable(),
    submittedAt: z.string().datetime(),
  }),
});

export const evidenceIdParamsSchema = z.object({ evidenceId: z.string().uuid() });

export const reviewQuerySchema = z.object({}).strict();

export const resolutionTimesResponseSchema = z.object({
  data: z.array(
    z.object({
      openingMonth: z.string().regex(/^\d{4}-\d{2}$/),
      sampleCount: z.number().int().positive(),
      averageResolutionTimeMs: z.number(),
    }),
  ),
});

export const evidenceQueueResponseSchema = z.object({
  data: z.array(
    z.object({
      chainDeliveryId,
      raisedAt: z.string().datetime(),
    }),
  ),
});

export const evidenceConfirmationReconciliationResponseSchema = z.object({
  data: z.array(z.object({
    disputeId: z.string().uuid(),
    chainDeliveryId: z.string(),
    submittedCount: z.number().int().nonnegative(),
    confirmedCount: z.number().int().nonnegative().nullable(),
    awaitingConfirmationCount: z.number().int().nonnegative().nullable(),
    chainLookupFailed: z.boolean(),
  })),
});

export const evidenceContentTypeSummaryResponseSchema = z.object({
  data: z.array(z.object({
    contentType: z.string(),
    count: z.number().int().nonnegative(),
  })),
});

export const disputeJournalParamsSchema = z.object({
  chainDeliveryId: chainDeliveryId
    .max(19)
    .refine((value) => /^\d+$/.test(value) && BigInt(value) <= 9_223_372_036_854_775_807n, {
      message: 'chainDeliveryId must fit in a signed 64-bit integer',
    })
    .describe('Non-negative integer string from 0 through 9223372036854775807.'),
});

const journalTimestamp = z.string().datetime();
export const disputeJournalResponseSchema = z.object({
  data: z.object({
    chainDeliveryId,
    events: z.array(
      z.discriminatedUnion('type', [
        z.object({ type: z.literal('opened'), timestamp: journalTimestamp }),
        z.object({
          type: z.literal('evidence_submitted'),
          timestamp: journalTimestamp,
          evidenceId: z.string().uuid(),
        }),
        z.object({ type: z.literal('resolved'), timestamp: journalTimestamp }),
      ]),
    ),
  }),
});

/**
 * Delay from dispute opening to earliest evidence creation, grouped by UTC
 * opening week (`YYYY-MM-DD` Monday). Cases without evidence are reported
 * separately in `withoutEvidenceCount`. (#872)
 */
export const firstEvidenceDelayResponseSchema = z.object({
  data: z.object({
    weeks: z.array(
      z.object({
        openingWeek: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        sampleCount: z.number().int().nonnegative(),
        averageDelayMs: z.number().nullable(),
        withoutEvidenceCount: z.number().int().nonnegative(),
      }),
    ),
    withoutEvidenceCount: z.number().int().nonnegative(),
  }),
});

/**
 * Restricted audit trail for successful authenticated evidence downloads (#871).
 */
export const evidenceAccessAuditResponseSchema = z.object({
  data: z.object({
    evidenceId: z.string().uuid(),
    accesses: z.array(
      z.object({
        id: z.string().uuid(),
        actorId: z.string().uuid().nullable(),
        actorLabel: z.string(),
        actorRole: z.string().nullable(),
        accessedAt: z.string().datetime(),
      }),
    ),
  }),
});

/**
 * Assign evidence items to a named exhibit for a single dispute case (#870).
 */
export const assignEvidenceExhibitBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  evidenceIds: z.array(z.string().uuid()).min(1).max(100),
});

export const assignEvidenceExhibitResponseSchema = z.object({
  data: z.object({
    disputeId: z.string().uuid(),
    chainDeliveryId: z.string(),
    name: z.string().min(1).max(120),
    evidenceIds: z.array(z.string().uuid()),
  }),
});

export const listCaseExhibitsResponseSchema = z.object({
  data: z.object({
    disputeId: z.string().uuid(),
    chainDeliveryId: z.string(),
    exhibits: z.array(
      z.object({
        name: z.string().min(1).max(120),
        items: z.array(
          z.object({
            evidenceId: z.string().uuid(),
            hash: evidenceHash,
            contentType: z.string(),
            uploadedBy: z.string().max(255),
            createdAt: z.string().datetime(),
          }),
        ),
      }),
    ),
  }),
});

export const evidenceSubmissionSchema = z.object({
  citesEvidenceId: z.string().nullable().optional(),
});
