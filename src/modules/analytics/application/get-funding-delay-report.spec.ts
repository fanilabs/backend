import { describe, expect, it } from 'vitest';
import { createGetFundingDelayReportUseCase } from './get-funding-delay-report.js';
import { createFakeAnalyticsReader } from './__fixtures__/fakes.js';

describe('getFundingDelayReport', () => {
  it('reports unfunded shipments separately from zero-delay funding', async () => {
    const reader = createFakeAnalyticsReader();
    reader.setFundingDelay([
      { chainDeliveryId: 1n, deliveryCreatedAt: new Date('2026-01-01T00:00:00Z'), escrowCreatedAt: new Date('2026-01-01T00:00:00Z'), fundingDelaySeconds: 0 },
      { chainDeliveryId: 2n, deliveryCreatedAt: new Date('2026-01-01T00:00:00Z'), escrowCreatedAt: null, fundingDelaySeconds: null },
      { chainDeliveryId: 3n, deliveryCreatedAt: new Date('2026-01-01T00:00:00Z'), escrowCreatedAt: new Date('2026-01-01T00:05:00Z'), fundingDelaySeconds: 300 },
    ]);
    const useCase = createGetFundingDelayReportUseCase({ analyticsReader: reader });

    const res = await useCase();
    expect(res.summary.fundedCount).toBe(2);
    expect(res.summary.unfundedCount).toBe(1);
    expect(res.summary.zeroDelayCount).toBe(1);
    expect(res.unfunded[0].status).toBe('UNFUNDED');
    expect(res.unfunded[0].escrowCreatedAt).toBeNull();
    expect(res.funded.find(x => x.chainDeliveryId === '1')?.fundingDelaySeconds).toBe(0);
    expect(res.summary.averageFundingDelaySeconds).toBe(150);
  });
});
