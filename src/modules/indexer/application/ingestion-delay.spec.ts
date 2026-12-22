import { describe, expect, it } from 'vitest';
import { measureIngestionDelay } from './ingestion-delay.js';
describe('measureIngestionDelay (#846)', () => {
  it('reports negative observations separately from percentiles', () => {
    const r = measureIngestionDelay([
      { contract: 'vault', network: 'testnet', ledgerClosedAt: '2026-01-01T00:00:00Z', ingestedAt: '2026-01-01T00:00:01Z' },
      { contract: 'vault', network: 'testnet', ledgerClosedAt: '2026-01-01T00:00:05Z', ingestedAt: '2026-01-01T00:00:00Z' },
    ]);
    expect(r[0]).toMatchObject({ samples: 1, p50Ms: 1000, negativeCount: 1 });
  });
});
