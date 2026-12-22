import { describe, expect, it } from 'vitest';
import { weekdayShipmentDemand } from './weekday-shipment-demand.js';
describe('weekdayShipmentDemand (#858)', () => {
  it('converts chain timestamps into the selected timezone before grouping', () => {
    const r = weekdayShipmentDemand(['2026-01-05T23:30:00Z'], 'America/New_York');
    // UTC Monday 23:30 is still Sunday in New York.
    expect(r.find((d) => d.weekday === 'Sunday')?.count).toBe(1);
    expect(r).toHaveLength(7);
  });
});
