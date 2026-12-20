import { describe, expect, it } from 'vitest';
import { appendCheckpointMovement } from './checkpoint-movement-history.js';

describe('appendCheckpointMovement (#850)', () => {
  const t = '2026-01-01T00:00:00Z';
  it('records a transition', () => {
    expect(appendCheckpointMovement([], 10, t)).toEqual([{ ledger: 10, recordedAt: t }]);
  });
  it('does not create an entry for an unchanged position', () => {
    const h = [{ ledger: 10, recordedAt: t }];
    expect(appendCheckpointMovement(h, 10, '2026-01-02T00:00:00Z')).toEqual(h);
  });
});
