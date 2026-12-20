import { describe, expect, it } from 'vitest';
import { exportEventsNdjson } from './export-events-ndjson.js';

describe('exportEventsNdjson (#849)', () => {
  const ev = (ledger: number, topic: string) => ({
    network: 'testnet', contractName: 'vault', ledgerSeq: ledger, topics: [topic],
  });
  it('is bounded and ordered, preserving ledger precision', () => {
    const result = exportEventsNdjson([ev(20, 'b'), ev(10, 'a'), ev(30, 'c')], 2);
    const lines = result.split('\n').map((l) => JSON.parse(l));
    expect(lines).toHaveLength(2);
    expect(lines.map((l) => l.ledgerSeq)).toEqual(['10', '20']);
  });
  it('keeps large ledger numbers exact as strings', () => {
    const r = exportEventsNdjson([{ ...ev(1, 'a'), ledgerSeq: '9007199254740993' }], 10);
    expect(JSON.parse(r).ledgerSeq).toBe('9007199254740993');
  });
});
