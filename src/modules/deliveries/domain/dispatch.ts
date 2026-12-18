import type { Delivery } from './entities.js';

export interface DeliveriesByOrigin {
  origin: string;
  deliveries: Delivery[];
}

/**
 * Groups deliveries by pickup location. Groups are sorted by origin
 * (code-unit order, so the result is deterministic); deliveries inside a
 * group keep the order they were supplied in.
 */
export function groupDeliveriesByOrigin(deliveries: Delivery[]): DeliveriesByOrigin[] {
  const groups = new Map<string, Delivery[]>();
  for (const delivery of deliveries) {
    const group = groups.get(delivery.origin);
    if (group) group.push(delivery);
    else groups.set(delivery.origin, [delivery]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([origin, grouped]) => ({ origin, deliveries: grouped }));
}
