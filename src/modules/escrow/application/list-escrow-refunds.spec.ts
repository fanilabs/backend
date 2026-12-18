import { describe, expect, it } from 'vitest';
import { createListEscrowRefundsUseCase } from './list-escrow-refunds.js';
import type {
  Escrow,
  EscrowReconciliationReader,
  RefundedEscrowPageRequest,
} from '../domain/index.js';

function refunded(id: string, refundedAt: string): Escrow {
  return {
    id,
    chainDeliveryId: 1n,
    senderAddress: 'G'.padEnd(56, 'A'),
    recipientAddress: 'G'.padEnd(56, 'B'),
    driverAddress: 'G'.padEnd(56, 'C'),
    token: 'USDC',
    amount: 100n,
    platformFee: null,
    status: 'REFUNDED',
    disputedBy: null,
    disputedAt: null,
    releasedAt: null,
    refundedAt: new Date(refundedAt),
    createdAtChain: new Date('2026-01-01T00:00:00Z'),
    isVerified: true,
  };
}

/** In-memory journal sorted by (refundedAt, id), honouring the request cursor. */
function createJournalReader(rows: Escrow[]): EscrowReconciliationReader & {
  requests: RefundedEscrowPageRequest[];
} {
  const sorted = [...rows].sort(
    (a, b) =>
      (a.refundedAt as Date).getTime() - (b.refundedAt as Date).getTime() ||
      a.id.localeCompare(b.id),
  );
  const requests: RefundedEscrowPageRequest[] = [];
  return {
    requests,
    async listReleasedFeeObservations() {
      return [];
    },
    async listRefundedEscrows(request) {
      requests.push(request);
      const after = request.after;
      const remaining = sorted.filter((row) => {
        if (!after) return true;
        const time = (row.refundedAt as Date).getTime();
        const cursorTime = after.refundedAt.getTime();
        return time > cursorTime || (time === cursorTime && row.id > after.id);
      });
      return remaining.slice(0, request.limit);
    },
  };
}

describe('listEscrowRefunds', () => {
  it('pages through equal refundedAt timestamps without loss or repetition', async () => {
    const sameTime = '2026-05-01T12:00:00.000Z';
    const rows = [
      refunded('00000000-0000-4000-8000-000000000003', sameTime),
      refunded('00000000-0000-4000-8000-000000000001', sameTime),
      refunded('00000000-0000-4000-8000-000000000002', sameTime),
      refunded('00000000-0000-4000-8000-000000000004', '2026-05-02T00:00:00.000Z'),
    ];
    const reader = createJournalReader(rows);
    const listEscrowRefunds = createListEscrowRefundsUseCase({ reconciliationReader: reader });

    const seen: string[] = [];
    let cursor: { refundedAt: Date; id: string } | undefined;
    for (;;) {
      const page = await listEscrowRefunds({ limit: 2, ...(cursor && { after: cursor }) });
      seen.push(...page.items.map((item) => item.id));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }

    expect(seen).toEqual([
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000003',
      '00000000-0000-4000-8000-000000000004',
    ]);
  });

  it('returns a null cursor on the final page', async () => {
    const reader = createJournalReader([
      refunded('00000000-0000-4000-8000-000000000001', '2026-05-01T00:00:00.000Z'),
    ]);
    const listEscrowRefunds = createListEscrowRefundsUseCase({ reconciliationReader: reader });

    const page = await listEscrowRefunds({ limit: 5 });

    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBeNull();
  });

  it('clamps the requested limit to the maximum page size', async () => {
    const reader = createJournalReader([]);
    const listEscrowRefunds = createListEscrowRefundsUseCase({ reconciliationReader: reader });

    const page = await listEscrowRefunds({ limit: 10_000 });

    expect(page.limit).toBe(200);
    expect(reader.requests[0]?.limit).toBe(201);
  });
});
