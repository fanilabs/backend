import { z } from 'zod';

export const reportPageQuerySchema = z.object({
  limit: z.string().regex(/^[1-9]\d{0,2}$/).transform(Number).pipe(z.number().max(200)).optional(),
  offset: z.string().regex(/^(0|[1-9]\d{0,9})$/).transform(Number)
    .pipe(z.number().max(2_147_483_647)).optional(),
}).strict();

const reportErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
  requestId: z.string(),
});

export const reviewerReportErrors = {
  400: reportErrorSchema.describe('Invalid query parameters'),
  401: reportErrorSchema.describe('Authentication required'),
  403: reportErrorSchema.describe('Administrator role required'),
};
