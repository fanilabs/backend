import type { Escrow, EscrowReconciliationReader, RefundJournalCursor } from '../domain/index.js';

export interface ListEscrowRefundsInput {
  limit?: number;
  /** Position just after the last row of the previous page. */
  after?: RefundJournalCursor;
}

export interface ListEscrowRefundsResult {
  items: Escrow[];
  /** Effective page size after clamping to `MAX_LIMIT`. */
  limit: number;
  /** Opaque cursor for the next page, or `null` on the final page. */
  nextCursor: RefundJournalCursor | null;
}

export interface ListEscrowRefundsDeps {
  reconciliationReader: EscrowReconciliationReader;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

/**
 * Returns refunded escrows in refund-journal order: `refundedAt` ascending,
 * then escrow id ascending as a stable tie breaker. Only `REFUNDED` escrows
 * appear, and equal timestamps paginate without loss or repetition.
 */
export function createListEscrowRefundsUseCase(deps: ListEscrowRefundsDeps) {
  return async function listEscrowRefunds(
    input: ListEscrowRefundsInput = {},
  ): Promise<ListEscrowRefundsResult> {
    const limit = Math.min(Math.max(input.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);

    // Fetch one extra row to detect a following page without a count query.
    const rows = await deps.reconciliationReader.listRefundedEscrows({
      limit: limit + 1,
      ...(input.after !== undefined && { after: input.after }),
    });

    const hasNextPage = rows.length > limit;
    const items = hasNextPage ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    const nextCursor =
      hasNextPage && last && last.refundedAt
        ? { refundedAt: last.refundedAt, id: last.id }
        : null;

    return { items, limit, nextCursor };
  };
}
