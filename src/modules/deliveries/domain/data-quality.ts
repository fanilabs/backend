/**
 * Lifecycle timestamps that must occur in this chronological order:
 * `createdAtChain` <= `transitStartedAt` <= `deliveredAt`. Only the ones that
 * are actually set can take part in a conflict.
 */
export type LifecycleTimestampField = 'createdAtChain' | 'transitStartedAt' | 'deliveredAt';

/** The subset of a delivery needed to check its milestone dates. */
export interface TimestampSnapshot {
  chainDeliveryId: bigint;
  createdAtChain: Date;
  transitStartedAt: Date | null;
  deliveredAt: Date | null;
}

/**
 * One violated ordering between two milestone timestamps. `fields` lists the
 * pair in the order it must occur (earlier field first); the stored values
 * have that order reversed.
 */
export interface TimestampConflict {
  chainDeliveryId: bigint;
  fields: [LifecycleTimestampField, LifecycleTimestampField];
}

/**
 * Returns every milestone ordering violated by a single delivery. Each pair
 * is checked independently, so one delivery can yield more than one conflict.
 */
export function findTimestampConflicts(snapshot: TimestampSnapshot): TimestampConflict[] {
  const { chainDeliveryId, createdAtChain, transitStartedAt, deliveredAt } = snapshot;
  const conflicts: TimestampConflict[] = [];

  const check = (
    earlierField: LifecycleTimestampField,
    earlier: Date | null,
    laterField: LifecycleTimestampField,
    later: Date | null,
  ): void => {
    if (earlier === null || later === null) return;
    if (later.getTime() < earlier.getTime()) {
      conflicts.push({ chainDeliveryId, fields: [earlierField, laterField] });
    }
  };

  check('createdAtChain', createdAtChain, 'transitStartedAt', transitStartedAt);
  check('transitStartedAt', transitStartedAt, 'deliveredAt', deliveredAt);
  check('createdAtChain', createdAtChain, 'deliveredAt', deliveredAt);

  return conflicts;
}
