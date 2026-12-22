import { describe, expect, it } from 'vitest';
import { oldestUnprocessedEvent } from './oldest-unprocessed-event.js';
describe('oldestUnprocessedEvent (#848)', () => {
  it('omits contracts with an empty backlog', () => {
    const r = oldestUnprocessedEvent([
      { network: 'testnet', contract: 'vault', ledgerSeq: 5, ingestedAt: '2026-01-01T00:00:00Z', processed: false },
      { network: 'testnet', contract: 'router', ledgerSeq: 9, ingestedAt: '2026-01-01T00:00:00Z', processed: true },
    ], '2026-01-01T00:01:00Z');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ contract: 'vault', ledger: 5, ageMs: 60000 });
  });
});
