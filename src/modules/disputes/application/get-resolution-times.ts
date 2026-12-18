export interface ResolutionTimeReader {
  getResolutionTimes(): Promise<Array<{
    openingMonth: string;
    sampleCount: bigint;
    averageResolutionTimeMs: number;
  }>>;
}

export function createGetResolutionTimesUseCase(reader: ResolutionTimeReader) {
  return async () => {
    const rows = await reader.getResolutionTimes();
    return rows.map((row) => ({ ...row, sampleCount: Number(row.sampleCount) }));
  };
}
