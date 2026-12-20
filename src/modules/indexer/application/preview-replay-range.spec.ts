import { describe, expect, it } from 'vitest';
import { previewReplayRange } from './preview-replay-range.js';

describe('previewReplayRange (#852)', () => {
  it('counts candidates and first/last positions without mutating input', () => {
    const events = [
      { ledger: 5, state: 'x' }, { ledger: 10, state: 'y' }, { ledger: 20, state: 'z' },
    ];
    const snapshot = JSON.stringify(events);
    expect(previewReplayRange(events, 10, 20)).toEqual({
      candidateCount: 2, firstLedger: 10, lastLedger: 20,
    });
    expect(JSON.stringify(events)).toBe(snapshot); // read-only
  });
});
