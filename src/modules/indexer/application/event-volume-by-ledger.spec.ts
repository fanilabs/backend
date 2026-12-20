import { describe, expect, it } from 'vitest';
import { eventVolumeByLedger } from './event-volume-by-ledger.js';

describe('eventVolumeByLedger (#851)', () => {
  it('includes ledgers with no events as zero counts', () => {
    expect(eventVolumeByLedger([{ ledger: 11, count: 3 }], 10, 12)).toEqual([
      { ledger: 10, count: 0 }, { ledger: 11, count: 3 }, { ledger: 12, count: 0 },
    ]);
  });
});
