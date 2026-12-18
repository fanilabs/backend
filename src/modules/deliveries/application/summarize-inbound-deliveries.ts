import type { DeliveryRepository, DeliveryStatus } from '../domain/index.js';

export const DELIVERY_STATUSES: readonly DeliveryStatus[] = [
  'PENDING',
  'ACTIVE',
  'IN_TRANSIT',
  'DELIVERED',
  'DISPUTED',
  'CANCELLED',
];

export interface SummarizeInboundDeliveriesDeps {
  deliveryRepository: DeliveryRepository;
}

export interface InboundDeliverySummary {
  recipientAddress: string;
  /** Count per status. Every status is present, zero when nothing matches. */
  counts: Record<DeliveryStatus, number>;
}

/**
 * Creates a use case that returns how many deliveries a wallet is receiving,
 * grouped by status. Matching is on the recipient field only, so shipments
 * where the wallet is merely the sender are excluded.
 */
export function createSummarizeInboundDeliveriesUseCase(deps: SummarizeInboundDeliveriesDeps) {
  return async function summarizeInboundDeliveries(input: {
    recipientAddress: string;
  }): Promise<InboundDeliverySummary> {
    const deliveries = await deps.deliveryRepository.list({
      recipientAddress: input.recipientAddress,
    });

    const counts = Object.fromEntries(DELIVERY_STATUSES.map((status) => [status, 0])) as Record<
      DeliveryStatus,
      number
    >;
    for (const delivery of deliveries) {
      counts[delivery.status] += 1;
    }

    return { recipientAddress: input.recipientAddress, counts };
  };
}
