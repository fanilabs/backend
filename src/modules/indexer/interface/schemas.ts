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

export const processingDelayQuerySchema = z
  .object({
    contractName: z.string().trim().min(1).max(MAX_CONTRACT_NAME_LENGTH).optional(),
  })
  .strict();

export const processingDelayResponseSchema = z.object({
  data: z.array(
    z.object({
      contractName: z.string().max(MAX_CONTRACT_NAME_LENGTH),
      processedCount: z.number().int().nonnegative(),
      pendingCount: z.number().int().nonnegative(),
      averageDelayMs: z.number().nullable(),
      maxDelayMs: z.number().nullable(),
    }),
  ),
});
