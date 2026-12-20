import { z } from 'zod';

const MAX_CONTRACT_NAME_LENGTH = 255;

const contractHealthSchema = z.object({
  contractName: z.string().max(MAX_CONTRACT_NAME_LENGTH),
  configured: z.boolean(),
  lastLedgerSeq: z.string().max(20).nullable(),
  lagLedgers: z.number().nullable(),
  healthy: z.boolean(),
});

export const indexerHealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  latestLedger: z.number(),
  contracts: z.array(contractHealthSchema),
});

const MAX_LEDGER_SEQ = Number.MAX_SAFE_INTEGER;

export const eventTopicFrequencyQuerySchema = z
  .object({
    fromLedger: z.coerce.number().int().nonnegative().max(MAX_LEDGER_SEQ),
    toLedger: z.coerce.number().int().nonnegative().max(MAX_LEDGER_SEQ),
  })
  .refine((query) => query.fromLedger <= query.toLedger, {
    message: 'fromLedger must be less than or equal to toLedger',
    path: ['fromLedger'],
  });

export const eventTopicFrequencyResponseSchema = z.object({
  data: z.array(
    z.object({
      contractName: z.string().max(MAX_CONTRACT_NAME_LENGTH),
      /** `null` is the bucket for events with no primary topic. */
      primaryTopic: z.string().nullable(),
      count: z.number().int().nonnegative(),
    }),
  ),
});

export const firstTopicObservationSchema = z.object({
  contractName: z.string(),
  topic: z.string(),
  firstLedger: z.number().int(),
});
export const firstTopicObservationsResponseSchema = z.object({
  data: z.array(firstTopicObservationSchema),
});

export const replayPreviewQuerySchema = z.object({
  fromLedger: z.coerce.number().int(),
  toLedger: z.coerce.number().int(),
}).refine((q) => q.fromLedger <= q.toLedger, { message: 'fromLedger must be <= toLedger' });
export const replayPreviewResponseSchema = z.object({
  data: z.object({
    candidateCount: z.number().int(),
    firstLedger: z.number().int().nullable(),
    lastLedger: z.number().int().nullable(),
  }),
});

export const eventVolumeQuerySchema = z.object({
  contractName: z.string(),
  fromLedger: z.coerce.number().int(),
  toLedger: z.coerce.number().int(),
}).refine((q) => q.toLedger - q.fromLedger <= 1000, {
  message: 'interval must be at most 1000 ledgers',
});
export const eventVolumeResponseSchema = z.object({
  data: z.array(z.object({ ledger: z.number().int(), count: z.number().int() })),
});

export const exportEventsQuerySchema = z.object({
  network: z.string(),
  contractName: z.string(),
  fromLedger: z.coerce.number().int(),
  toLedger: z.coerce.number().int(),
  limit: z.coerce.number().int().min(1).max(1000).default(1000),
}).refine((q) => q.fromLedger <= q.toLedger, { message: 'fromLedger must be <= toLedger' });

export const checkpointMovementSchema = z.object({
  ledger: z.number().int(),
  recordedAt: z.string().datetime({ offset: false }),
});
export const checkpointMovementHistoryResponseSchema = z.object({
  data: z.array(checkpointMovementSchema),
});
});

export const eventsByTransactionQuerySchema = z.object({
  network: z.string().min(1), txHash: z.string().min(1),
});
export const eventsByTransactionResponseSchema = z.object({
  data: z.array(z.object({ id: z.string(), ledger: z.number().int() })),
});
