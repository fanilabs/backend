import { describe, expect, it } from 'vitest';
import { driverWorkloadConcentration } from './driver-workload-concentration.js';

describe('driverWorkloadConcentration (#856)', () => {
  it('returns shares, sample size and deterministic tie handling', () => {
    const r = driverWorkloadConcentration(['b', 'a', 'b', 'a', 'c'], 2);
    expect(r.totalCompleted).toBe(5);
    // b and a tie at 2 each; 'a' sorts first, then 'b' -> top 2 count = 4.
    expect(r.topNShare).toBeCloseTo(0.8);
    expect(r.topDriverShare).toBeCloseTo(0.4);
    expect(driverWorkloadConcentration([], 5).topNShare).toBe(0);
  });
});
