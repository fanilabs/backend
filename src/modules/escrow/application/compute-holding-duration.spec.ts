import { describe, expect, it } from 'vitest';
import { createComputeHoldingDurationUseCase } from './compute-holding-duration.js';
import type {
  EscrowReconciliationReader,
  SettledEscrowTiming,
} from '../domain/index.js';

function createReader(timings: SettledEscrowTiming[]): EscrowReconciliationReader {
  return {
    async listReleasedFeeObservations() {
      return [];
    },
    async listRefundedEscrows() {
      return [];
    },
    async listSettledEscrowTimings() {
      return timings;
    },
  };
}

describe('computeHoldingDuration', () => {
  it('reports min, max and average duration per terminal outcome', async () => {
    const created = new Date('2026-01-01T00:00:00Z');
    const computeHoldingDuration = createComputeHoldingDurationUseCase({
      reconciliationReader: createReader([
        { outcome: 'RELEASED', createdAtChain: created, settledAt: new Date('2026-01-01T00:01:00Z') },
        { outcome: 'RELEASED', createdAtChain: created, settledAt: new Date('2026-01-01T00:02:00Z') },
        { outcome: 'REFUNDED', createdAtChain: created, settledAt: new Date('2026-01-01T01:00:00Z') },
      ]),
    });

    const stats = await computeHoldingDuration();

    expect(stats).toEqual([
      { outcome: 'RELEASED', count: 2, minSeconds: 60, maxSeconds: 120, averageSeconds: 90 },
      { outcome: 'REFUNDED', count: 1, minSeconds: 3600, maxSeconds: 3600, averageSeconds: 3600 },
    ]);
  });

  it('reports null statistics for an outcome with no settled escrows', async () => {
    const computeHoldingDuration = createComputeHoldingDurationUseCase({
      reconciliationReader: createReader([]),
    });

    const stats = await computeHoldingDuration();

    expect(stats).toEqual([
      { outcome: 'RELEASED', count: 0, minSeconds: null, maxSeconds: null, averageSeconds: null },
      { outcome: 'REFUNDED', count: 0, minSeconds: null, maxSeconds: null, averageSeconds: null },
    ]);
  });
});
