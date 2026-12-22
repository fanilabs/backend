import type {
  ContractProcessingDelay,
  ProcessingDelayReader,
  ProcessingDelayRecord,
} from '../domain/index.js';

export interface GetProcessingDelayDeps {
  processingDelayReader: ProcessingDelayReader;
}

export interface GetProcessingDelayInput {
  network: string;
  contractName?: string;
}

/**
 * Aggregates `processedAt - ingestedAt` per contract. Unprocessed events
 * (`processedAt === null`) are counted in `pendingCount` and have no
 * completed duration.
 */
export function summarizeProcessingDelay(
  records: ProcessingDelayRecord[],
): ContractProcessingDelay[] {
  const byContract = new Map<
    string,
    {
      processedCount: number;
      pendingCount: number;
      totalDelayMs: number;
      maxDelayMs: number | null;
    }
  >();

  for (const record of records) {
    const bucket = byContract.get(record.contractName) ?? {
      processedCount: 0,
      pendingCount: 0,
      totalDelayMs: 0,
      maxDelayMs: null,
    };

    if (record.processedAt === null) {
      bucket.pendingCount += 1;
    } else {
      const delayMs = record.processedAt.getTime() - record.ingestedAt.getTime();
      bucket.processedCount += 1;
      bucket.totalDelayMs += delayMs;
      bucket.maxDelayMs =
        bucket.maxDelayMs === null ? delayMs : Math.max(bucket.maxDelayMs, delayMs);
    }

    byContract.set(record.contractName, bucket);
  }

  return Array.from(byContract.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([contractName, bucket]) => ({
      contractName,
      processedCount: bucket.processedCount,
      pendingCount: bucket.pendingCount,
      averageDelayMs:
        bucket.processedCount > 0 ? bucket.totalDelayMs / bucket.processedCount : null,
      maxDelayMs: bucket.maxDelayMs,
    }));
}

export function createGetProcessingDelayUseCase(deps: GetProcessingDelayDeps) {
  return async function getProcessingDelay(
    input: GetProcessingDelayInput,
  ): Promise<ContractProcessingDelay[]> {
    const records = await deps.processingDelayReader.listEventTimings({
      network: input.network,
      contractName: input.contractName,
    });
    return summarizeProcessingDelay(records);
  };
}
