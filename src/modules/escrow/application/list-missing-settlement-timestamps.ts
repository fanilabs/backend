export interface EscrowReviewReader {
  listMissingSettlementTimestamps(): Promise<Array<{ chainDeliveryId: bigint; missingTimestamp: 'releasedAt' | 'refundedAt' }>>;
}

export function createListMissingSettlementTimestampsUseCase(reader: EscrowReviewReader) {
  return async () => {
    const rows = await reader.listMissingSettlementTimestamps();
    return rows.map((row) => ({ ...row, chainDeliveryId: row.chainDeliveryId.toString() }));
  };
}
