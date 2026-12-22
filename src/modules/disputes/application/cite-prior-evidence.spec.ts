import { describe, expect, it } from 'vitest';
import { CrossDisputeReferenceError, citePriorEvidence } from './cite-prior-evidence.js';
describe('citePriorEvidence (#867)', () => {
  const evidence = [{ id: 'e1', disputeId: 'd1' }, { id: 'e2', disputeId: 'd2' }];
  it('accepts a same-case reference', () => {
    expect(citePriorEvidence('d1', evidence, 'e1').citesEvidenceId).toBe('e1');
  });
  it('rejects a reference to a different dispute', () => {
    expect(() => citePriorEvidence('d1', evidence, 'e2')).toThrow(CrossDisputeReferenceError);
  });
});
