import type { EscrowReconciliationReader } from '../domain/index.js';

export interface ListUnfundedDeliveriesInput {
  limit?: number;
  /** Return only delivery IDs strictly greater than this one (the previous page's last ID). */
  after?: bigint;
}

export interface ListUnfundedDeliveriesResult {
  chainDeliveryIds: bigint[];
  /** Effective page size after clamping to `MAX_LIMIT`. */
  limit: number;
  /** Last ID on this page when more rows may follow, otherwise `null`. */
  nextCursor: bigint | null;
}

export interface ListUnfundedDeliveriesDeps {
  reconciliationReader: EscrowReconciliationReader;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

/**
 * Lists deliveries whose read model has no corresponding escrow, so operations
 * can tell a missing escrow from a funded shipment with a pending delivery.
 * Disappears from the result as soon as the escrow row is synced.
 */
export function createListUnfundedDeliveriesUseCase(deps: ListUnfundedDeliveriesDeps) {
  return async function listUnfundedDeliveries(
    input: ListUnfundedDeliveriesInput = {},
  ): Promise<ListUnfundedDeliveriesResult> {
    const limit = Math.min(Math.max(input.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);

    // Fetch one extra ID to detect a following page without a count query.
    const rows = await deps.reconciliationReader.listDeliveryIdsWithoutEscrow({
      limit: limit + 1,
      ...(input.after !== undefined && { after: input.after }),
    });

    const hasNextPage = rows.length > limit;
    const chainDeliveryIds = hasNextPage ? rows.slice(0, limit) : rows;
    const last = chainDeliveryIds[chainDeliveryIds.length - 1];
    const nextCursor = hasNextPage && last !== undefined ? last : null;

    return { chainDeliveryIds, limit, nextCursor };
  };
}
