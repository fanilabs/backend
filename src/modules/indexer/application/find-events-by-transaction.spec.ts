import { describe, expect, it } from 'vitest';
import { findEventsByTransaction } from './find-events-by-transaction.js';
describe('findEventsByTransaction (#844)', () => {
  it('isolates identical hashes on different networks', () => {
    const events = [
      { id: 'a', network: 'testnet', txHash: '0xabc', ledgerSeq: 2 },
      { id: 'b', network: 'mainnet', txHash: '0xabc', ledgerSeq: 3 },
    ];
    expect(findEventsByTransaction(events, 'testnet', '0xABC')).toEqual([{ id: 'a', ledger: 2 }]);
    expect(findEventsByTransaction(events, 'mainnet', '0xabc')).toEqual([{ id: 'b', ledger: 3 }]);
  });
});
