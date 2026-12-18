export interface SettlementReviewReader {
  listMissingSettlementTimestamps(page: { limit: number; offset: number }): Promise<
    { id: string; chainDeliveryId: bigint; status: 'RELEASED' | 'REFUNDED' }[]
  >;
}

export function createListMissingSettlementTimestamps(reader: SettlementReviewReader) {
  return async ({ limit = 50, offset = 0 }: { limit?: number; offset?: number }) => {
    const rows = await reader.listMissingSettlementTimestamps({ limit, offset });
    return rows.map(({ id, chainDeliveryId, status }) => ({
      id,
      chainDeliveryId: chainDeliveryId.toString(),
      status,
      expectedTimestamp: status === 'RELEASED' ? 'releasedAt' as const : 'refundedAt' as const,
    }));
  };
}
