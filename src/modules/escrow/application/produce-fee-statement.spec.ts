import { describe, expect, it } from 'vitest';
import { createProduceFeeStatementUseCase } from './produce-fee-statement.js';
import type { ReleasedEscrowFeeObservation } from '../domain/index.js';

function createReader(observations: ReleasedEscrowFeeObservation[]) {
  return {
    async listReleasedFeeObservations() {
      return observations;
    },
  };
}

describe('produceFeeStatement', () => {
  it('separates missing fee observations from recorded zero fees', async () => {
    const produceFeeStatement = createProduceFeeStatementUseCase({
      reconciliationReader: createReader([
        { token: 'USDC', releasedAt: new Date('2026-03-02T10:00:00Z'), platformFee: 500n },
        { token: 'USDC', releasedAt: new Date('2026-03-09T10:00:00Z'), platformFee: 0n },
        { token: 'USDC', releasedAt: new Date('2026-03-15T10:00:00Z'), platformFee: null },
      ]),
    });

    const rows = await produceFeeStatement();

    expect(rows).toEqual([
      {
        month: '2026-03',
        token: 'USDC',
        recordedFeeTotal: 500n,
        recordedFeeCount: 2,
        zeroFeeCount: 1,
        missingFeeCount: 1,
      },
    ]);
  });

  it('groups by UTC release month and token, sorted by month then token', async () => {
    const produceFeeStatement = createProduceFeeStatementUseCase({
      reconciliationReader: createReader([
        { token: 'XLM', releasedAt: new Date('2026-04-01T00:00:00Z'), platformFee: 10n },
        { token: 'USDC', releasedAt: new Date('2026-03-31T23:59:59Z'), platformFee: 5n },
        { token: 'USDC', releasedAt: new Date('2026-04-01T00:00:00Z'), platformFee: 7n },
      ]),
    });

    const rows = await produceFeeStatement();

    expect(rows.map((row) => [row.month, row.token, row.recordedFeeTotal])).toEqual([
      ['2026-03', 'USDC', 5n],
      ['2026-04', 'USDC', 7n],
      ['2026-04', 'XLM', 10n],
    ]);
  });

  it('returns an empty statement when nothing was released', async () => {
    const produceFeeStatement = createProduceFeeStatementUseCase({
      reconciliationReader: createReader([]),
    });

    expect(await produceFeeStatement()).toEqual([]);
  });
});
