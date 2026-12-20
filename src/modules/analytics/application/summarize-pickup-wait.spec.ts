import { describe, expect, it } from 'vitest';
import { summarizePickupWait } from './summarize-pickup-wait.js';

describe('summarizePickupWait (#854)', () => {
  it('measures elapsed time and reports excluded rows', () => {
    const r = summarizePickupWait([
      { createdAtChain: '2026-01-01T00:00:00Z', transitStartedAt: '2026-01-01T01:00:00Z' },
      { createdAtChain: undefined, transitStartedAt: '2026-01-01T01:00:00Z' },
      { createdAtChain: '2026-01-02T00:00:00Z', transitStartedAt: '2026-01-01T00:00:00Z' },
    ]);
    expect(r.samples).toBe(1);
    expect(r.averageSeconds).toBe(3600);
    expect(r.excludedMissing).toBe(1);
    expect(r.excludedReversed).toBe(1);
  });
});
