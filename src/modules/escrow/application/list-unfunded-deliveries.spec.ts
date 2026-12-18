import { describe, expect, it } from 'vitest';
import { createListUnfundedDeliveriesUseCase } from './list-unfunded-deliveries.js';
import type { EscrowReconciliationReader } from '../domain/index.js';

/** Reader over a fixed set of delivery IDs that have no escrow row. */
function createReader(unfunded: bigint[]): EscrowReconciliationReader {
  const sorted = [...unfunded].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return {
    async listReleasedFeeObservations() {
      return [];
    },
    async listRefundedEscrows() {
      return [];
    },
    async listSettledEscrowTimings() {
      return [];
    },
    async listDeliveryIdsWithoutEscrow({ limit, after }) {
      return sorted.filter((id) => after === undefined || id > after).slice(0, limit);
    },
  };
}

describe('listUnfundedDeliveries', () => {
  it('pages through unfunded delivery IDs in ascending order', async () => {
    const listUnfundedDeliveries = createListUnfundedDeliveriesUseCase({
      reconciliationReader: createReader([5n, 1n, 3n]),
    });

    const first = await listUnfundedDeliveries({ limit: 2 });
    expect(first.chainDeliveryIds).toEqual([1n, 3n]);
    expect(first.nextCursor).toBe(3n);

    const second = await listUnfundedDeliveries({ limit: 2, after: first.nextCursor ?? undefined });
    expect(second.chainDeliveryIds).toEqual([5n]);
    expect(second.nextCursor).toBeNull();
  });

  it('returns an empty page when every delivery is funded', async () => {
    const listUnfundedDeliveries = createListUnfundedDeliveriesUseCase({
      reconciliationReader: createReader([]),
    });

    const page = await listUnfundedDeliveries();

    expect(page.chainDeliveryIds).toEqual([]);
    expect(page.nextCursor).toBeNull();
  });
});
