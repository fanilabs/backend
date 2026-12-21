export interface EvidenceContentTypeCountRow {
  contentType: string;
  count: bigint | number;
}

export interface EvidenceContentTypeSummaryReader {
  countByContentType(): Promise<EvidenceContentTypeCountRow[]>;
}

/**
 * Aggregates stored evidence count by content type for storage planning.
 * Includes all recorded media types. Unknown/legacy types are preserved as-is
 * (the stored value is the group key) so they remain distinguishable.
 */
export function createGetEvidenceContentTypeSummaryUseCase(reader: EvidenceContentTypeSummaryReader) {
  return async function getEvidenceContentTypeSummary() {
    const rows = await reader.countByContentType();
    return rows.map((row) => ({
      contentType: row.contentType,
      count: Number(row.count),
    }));
  };
}
