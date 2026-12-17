export interface DisputeResolutionMonth {
  openingMonth: string;
  sampleCount: number;
  averageResolutionMs: number;
}

export interface DisputeReportReader {
  summarizeResolutionTimes(): Promise<DisputeResolutionMonth[]>;
}

export function createDisputeReports(reader: DisputeReportReader) {
  return {
    summarizeResolutionTimes: () => reader.summarizeResolutionTimes(),
  };
}
