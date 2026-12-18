import type { Delivery, DeliveryRepository } from '../domain/index.js';

export interface LookupDeliveriesDeps {
  deliveryRepository: DeliveryRepository;
}

/** One requested ID's outcome. `delivery` is `null` when no record exists. */
export interface DeliveryLookupResult {
  chainDeliveryId: bigint;
  delivery: Delivery | null;
}

/**
 * Creates the use case for a bounded batch lookup. The results follow the
 * order of `chainDeliveryIds` exactly, including duplicates, and every
 * requested ID gets an entry: a missing record is reported explicitly as
 * `delivery: null` rather than being dropped from the list.
 */
export function createLookupDeliveriesUseCase(deps: LookupDeliveriesDeps) {
  return async function lookupDeliveries(
    chainDeliveryIds: bigint[],
  ): Promise<DeliveryLookupResult[]> {
    const found = await deps.deliveryRepository.findManyByChainIds(chainDeliveryIds);
    const byId = new Map(found.map((delivery) => [delivery.chainDeliveryId.toString(), delivery]));
    return chainDeliveryIds.map((chainDeliveryId) => ({
      chainDeliveryId,
      delivery: byId.get(chainDeliveryId.toString()) ?? null,
    }));
  };
}
