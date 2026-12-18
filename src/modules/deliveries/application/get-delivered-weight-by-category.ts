import type { CategoryWeightTotal, DeliveryRepository } from '../domain/index.js';
import { CARGO_CATEGORIES } from '../domain/index.js';

export interface GetDeliveredWeightByCategoryDeps {
  deliveryRepository: DeliveryRepository;
}

/**
 * Creates the use case for freight capacity planning: delivered grams and
 * shipment count per cargo category. Every category is returned, in a fixed
 * order, with zero totals where nothing was delivered, so clients never have
 * to handle missing keys.
 */
export function createGetDeliveredWeightByCategoryUseCase(
  deps: GetDeliveredWeightByCategoryDeps,
) {
  return async function getDeliveredWeightByCategory(): Promise<CategoryWeightTotal[]> {
    const totals = await deps.deliveryRepository.sumDeliveredWeightByCategory();
    const byCategory = new Map(totals.map((total) => [total.cargoCategory, total]));
    return CARGO_CATEGORIES.map(
      (cargoCategory) =>
        byCategory.get(cargoCategory) ?? {
          cargoCategory,
          deliveredWeightGrams: 0n,
          shipmentCount: 0,
        },
    );
  };
}
