export interface DisputeResolutionMonth {
  openingMonth: string;
  sampleCount: number;
  averageResolutionMs: number;
}

interface EvidenceQueueItem {
  id: string;
  chainDeliveryId: bigint;
  raisedAt: Date;
}

export interface DisputeAwardCounts {
  fullSender: number;
  split: number;
  zeroSender: number;
  unknown: number;
}

export interface DisputeReportReader {
  listWithoutEvidence(page: { limit: number; offset: number }): Promise<EvidenceQueueItem[]>;
  countAwards(): Promise<DisputeAwardCounts>;
  summarizeResolutionTimes(): Promise<DisputeResolutionMonth[]>;
}

export function createDisputeReports(reader: DisputeReportReader) {
  return {
    async listWithoutEvidence({ limit = 50, offset = 0 }: { limit?: number; offset?: number }) {
      const rows = await reader.listWithoutEvidence({ limit, offset });
      return rows.map(({ id, chainDeliveryId, raisedAt }) => ({
        id,
        chainDeliveryId: chainDeliveryId.toString(),
        raisedAt: raisedAt.toISOString(),
      }));
    },
    countAwards: () => reader.countAwards(),
    summarizeResolutionTimes: () => reader.summarizeResolutionTimes(),
  };
}
