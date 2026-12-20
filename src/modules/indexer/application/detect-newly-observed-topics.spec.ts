import { describe, expect, it } from 'vitest';
import { detectNewlyObservedTopics } from './detect-newly-observed-topics.js';

describe('detectNewlyObservedTopics (#853)', () => {
  it('records the first occurrence and never resets it on repeats', () => {
    const events = [
      { contractName: 'vault', topic: 'deposit', ledgerSeq: 10 },
      { contractName: 'vault', topic: 'deposit', ledgerSeq: 20 },
      { contractName: 'vault', topic: 'withdraw', ledgerSeq: 15 },
    ];
    const result = detectNewlyObservedTopics(events);
    expect(result).toHaveLength(2);
    expect(result.find((o) => o.topic === 'deposit')?.firstLedger).toBe(10);
    expect(result.find((o) => o.topic === 'withdraw')?.firstLedger).toBe(15);
  });

  it('skips topics already known', () => {
    const events = [{ contractName: 'vault', topic: 'deposit', ledgerSeq: 10 }];
    expect(detectNewlyObservedTopics(events, new Set(['vault\u0000deposit']))).toEqual([]);
  });
});
