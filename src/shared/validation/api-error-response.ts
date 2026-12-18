import { z } from 'zod';

export const apiErrorResponseSchema = z.object({
  requestId: z.string(),
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
