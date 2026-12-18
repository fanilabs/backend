export interface EvidenceQueueReader {
  listDisputesAwaitingEvidence(): Promise<Array<{ chainDeliveryId: bigint; raisedAt: Date }>>;
}

export function createListDisputesAwaitingEvidenceUseCase(reader: EvidenceQueueReader) {
  return async () => {
    const disputes = await reader.listDisputesAwaitingEvidence();
    return disputes.map(({ chainDeliveryId, raisedAt }) => ({
      chainDeliveryId: chainDeliveryId.toString(),
      raisedAt: raisedAt.toISOString(),
    }));
  };
}
