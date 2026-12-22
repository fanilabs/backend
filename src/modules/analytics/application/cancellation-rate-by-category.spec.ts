import { describe, expect, it } from 'vitest';
import { cancellationRateByCategory } from './cancellation-rate-by-category.js';
describe('cancellationRateByCategory (#857)', () => {
  it('reports an explicit zero denominator for a category with no deliveries', () => {
    const r = cancellationRateByCategory([
      { category: 'produce', status: 'DELIVERED' },
      { category: 'produce', status: 'CANCELLED' },
      { category: 'electronics', status: 'CANCELLED' },
    ]);
    expect(r).toHaveLength(2);
    expect(r[1]).toMatchObject({ category: 'produce', created: 2, cancelled: 1, cancellationRate: 0.5 });
  });
});
