import type { DeliveryRepository, RouteCount } from '../domain/index.js';

export interface CountDeliveriesByRouteDeps {
  deliveryRepository: DeliveryRepository;
}

/**
 * Creates a use case that counts shipments per ordered origin -> destination
 * pair. Each direction is its own corridor, so the return journey is reported
 * separately from the outbound one.
 */
export function createCountDeliveriesByRouteUseCase(deps: CountDeliveriesByRouteDeps) {
  return async function countDeliveriesByRoute(): Promise<RouteCount[]> {
    return deps.deliveryRepository.countByRoute();
  };
}
