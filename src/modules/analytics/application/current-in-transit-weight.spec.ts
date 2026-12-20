import { describe, expect, it } from 'vitest';
import { currentInTransitWeightByCategory } from './current-in-transit-weight.js';

describe('currentInTransitWeightByCategory (#855)', () => {
  it('sums in-transit weight and drops delivered shipments immediately', () => {
    const result = currentInTransitWeightByCategory([
      { status: 'IN_TRANSIT', category: 'produce', weightGrams: 1000 },
      { status: 'IN_TRANSIT', category: 'produce', weightGrams: 500 },
      { status: 'DELIVERED', category: 'produce', weightGrams: 9000 },
      { status: 'PENDING', category: 'produce', weightGrams: 7000 },
    ]);
    expect(result).toEqual({ produce: 1500 });
  });
});
