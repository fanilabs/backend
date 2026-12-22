import type { FirstEvidenceDelayReader, FirstEvidenceDelayRecord } from '../domain/index.js';

export interface FirstEvidenceDelayWeek {
  openingWeek: string;
  sampleCount: number;
  averageDelayMs: number | null;
  withoutEvidenceCount: number;
}

export interface GetFirstEvidenceDelayResult {
  weeks: FirstEvidenceDelayWeek[];
  withoutEvidenceCount: number;
}

/**
 * Returns the UTC Monday date (`YYYY-MM-DD`) for the ISO week containing `date`.
 */
function toUtcWeekStart(date: Date): string {
  const utcDay = date.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  const monday = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + diffToMonday),
  );
  return monday.toISOString().slice(0, 10);
}

/**
 * Aggregates earliest-evidence delay (`firstEvidenceAt - raisedAt`) grouped by
 * UTC opening week. Cases without evidence are never included in `sampleCount`
 * or `averageDelayMs`; they are tracked separately in `withoutEvidenceCount`.
 */
export function summarizeFirstEvidenceDelay(
  records: FirstEvidenceDelayRecord[],
): GetFirstEvidenceDelayResult {
  const byWeek = new Map<
    string,
    { sampleCount: number; totalDelayMs: number; withoutEvidenceCount: number }
  >();
  let totalWithoutEvidence = 0;

  for (const record of records) {
    const openingWeek = toUtcWeekStart(record.raisedAt);
    const bucket = byWeek.get(openingWeek) ?? {
      sampleCount: 0,
      totalDelayMs: 0,
      withoutEvidenceCount: 0,
    };

    if (record.firstEvidenceAt === null) {
      bucket.withoutEvidenceCount += 1;
      totalWithoutEvidence += 1;
    } else {
      bucket.sampleCount += 1;
      bucket.totalDelayMs += record.firstEvidenceAt.getTime() - record.raisedAt.getTime();
    }

    byWeek.set(openingWeek, bucket);
  }

  const weeks: FirstEvidenceDelayWeek[] = Array.from(byWeek.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([openingWeek, bucket]) => ({
      openingWeek,
      sampleCount: bucket.sampleCount,
      averageDelayMs: bucket.sampleCount > 0 ? bucket.totalDelayMs / bucket.sampleCount : null,
      withoutEvidenceCount: bucket.withoutEvidenceCount,
    }));

  return { weeks, withoutEvidenceCount: totalWithoutEvidence };
}

export function createGetFirstEvidenceDelayUseCase(reader: FirstEvidenceDelayReader) {
  return async function getFirstEvidenceDelay(): Promise<GetFirstEvidenceDelayResult> {
    const records = await reader.listFirstEvidenceTimings();
    return summarizeFirstEvidenceDelay(records);
  };
}
