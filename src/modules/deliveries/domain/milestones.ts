import type { Delivery } from './entities.js';

export type DeliveryMilestone = 'CREATED' | 'TRANSIT_STARTED' | 'DELIVERED';

export interface RecordedMilestone {
  milestone: DeliveryMilestone;
  occurredAt: Date;
}

/**
 * Returns the lifecycle milestones a delivery has actually reached, from the
 * chain timestamps on the read model, in chronological order. Milestones with
 * no recorded timestamp (e.g. transit or delivery on a still-pending shipment)
 * are omitted rather than reported as null.
 */
export function listRecordedMilestones(delivery: Delivery): RecordedMilestone[] {
  const milestones: RecordedMilestone[] = [
    { milestone: 'CREATED', occurredAt: delivery.createdAtChain },
  ];
  if (delivery.transitStartedAt) {
    milestones.push({ milestone: 'TRANSIT_STARTED', occurredAt: delivery.transitStartedAt });
  }
  if (delivery.deliveredAt) {
    milestones.push({ milestone: 'DELIVERED', occurredAt: delivery.deliveredAt });
  }
  // Array.prototype.sort is stable, so equal timestamps keep lifecycle order.
  return milestones.sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
}
