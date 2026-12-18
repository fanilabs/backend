import type { ResolutionOutcomeReader, ResolutionOutcomeRecord } from '../domain/index.js';

export interface GetResolverOutcomesDeps {
  resolutionOutcomeReader: ResolutionOutcomeReader;
}

export interface ResolverOutcome {
  resolverId: string;
  /** Count of resolved cases this resolver closed, including those with no
   * recorded share. */
  resolutionCount: number;
  /** Resolved cases that have a sender share recorded. */
  shareObservationCount: number;
  /** Resolved cases with no sender share recorded. Disclosed so that an
   * average built on fewer observations is not read as complete. */
  missingShareObservationCount: number;
  /** Mean `senderShareBps` over `shareObservationCount` cases, rounded to two
   * decimals. `null` when no share was observed. */
  averageSenderShareBps: number | null;
}

export interface GetResolverOutcomesResult {
  resolvers: ResolverOutcome[];
}

/** Only cases that have actually been resolved count. Open disputes are
 * excluded so that in-flight work doesn't skew resolver statistics. */
function isResolved(record: ResolutionOutcomeRecord): record is ResolutionOutcomeRecord & {
  resolvedBy: string;
} {
  return record.status !== 'OPEN' && record.resolvedBy !== null;
}

/** Pure aggregation, so the exclusion and disclosure rules can be
 * unit-tested without persistence. Output is sorted by `resolverId`. */
export function aggregateResolverOutcomes(
  records: ResolutionOutcomeRecord[],
): ResolverOutcome[] {
  const byResolver = new Map<string, { count: number; shares: number[]; missing: number }>();

  for (const record of records) {
    if (!isResolved(record)) continue;
    const bucket = byResolver.get(record.resolvedBy) ?? { count: 0, shares: [], missing: 0 };
    bucket.count += 1;
    if (record.senderShareBps === null) {
      bucket.missing += 1;
    } else {
      bucket.shares.push(record.senderShareBps);
    }
    byResolver.set(record.resolvedBy, bucket);
  }

  return [...byResolver.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([resolverId, bucket]) => {
      const observed = bucket.shares.length;
      const sum = bucket.shares.reduce((total, share) => total + share, 0);
      return {
        resolverId,
        resolutionCount: bucket.count,
        shareObservationCount: observed,
        missingShareObservationCount: bucket.missing,
        averageSenderShareBps:
          observed === 0 ? null : Math.round((sum / observed) * 100) / 100,
      };
    });
}

export function createGetResolverOutcomesUseCase(deps: GetResolverOutcomesDeps) {
  return async function getResolverOutcomes(): Promise<GetResolverOutcomesResult> {
    const records = await deps.resolutionOutcomeReader.listResolutionOutcomes();
    return { resolvers: aggregateResolverOutcomes(records) };
  };
}
