import { z } from 'zod';

export const gmvResponseSchema = z.object({
  data: z.array(
    z.object({
      token: z.string(),
      releasedAmount: z.string().max(100),
      releasedCount: z.number().int(),
    }),
  ),
});

export const completionRateResponseSchema = z.object({
  data: z.object({
    totalDeliveries: z.number().int(),
    deliveredCount: z.number().int(),
    completionRate: z.number(),
  }),
});

export const disputeRateResponseSchema = z.object({
  data: z.object({
    totalDeliveries: z.number().int(),
    disputedCount: z.number().int(),
    disputeRate: z.number(),
  }),
});

export const driverTierDistributionResponseSchema = z.object({
  data: z.object({
    bronze: z.number().int(),
    silver: z.number().int(),
    gold: z.number().int(),
    total: z.number().int(),
  }),
});

const utcTimestamp = z.string().datetime({ offset: false });
export const rateWindowQuerySchema = z.object({ from: utcTimestamp.optional(), to: utcTimestamp.optional() }).refine(
  ({ from, to }) => !from || !to || new Date(from) < new Date(to),
  { message: 'from must be before to' },
);

export const inTransitWeightResponseSchema = z.object({
  data: z.record(z.string(), z.number()),
});

export const pickupWaitResponseSchema = z.object({
  data: z.object({
    samples: z.number().int(),
    excludedMissing: z.number().int(),
    excludedReversed: z.number().int(),
    averageSeconds: z.number(),
    p50Seconds: z.number(),
  }),
});

export const driverWorkloadConcentrationResponseSchema = z.object({
  data: z.object({
    totalCompleted: z.number().int(),
    topN: z.number().int(),
    topNShare: z.number(),
    topDriverShare: z.number(),
  }),
});

export const fundingDelayReportResponseSchema = z.object({
  data: z.object({
    funded: z.array(z.object({
      chainDeliveryId: z.string(),
      deliveryCreatedAt: z.string().datetime(),
      escrowCreatedAt: z.string().datetime().nullable(),
      fundingDelaySeconds: z.number().nullable(),
      status: z.literal('FUNDED'),
    })),
    unfunded: z.array(z.object({
      chainDeliveryId: z.string(),
      deliveryCreatedAt: z.string().datetime(),
      escrowCreatedAt: z.string().datetime().nullable(),
      fundingDelaySeconds: z.number().nullable(),
      status: z.literal('UNFUNDED'),
    })),
    summary: z.object({
      fundedCount: z.number().int(),
      unfundedCount: z.number().int(),
      averageFundingDelaySeconds: z.number().nullable(),
      zeroDelayCount: z.number().int(),
    }),
  }),
});
