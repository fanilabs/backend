import type { DeliveryRepository } from '../domain/index.js';

export interface SummarizeTransitDurationsDeps {
  deliveryRepository: DeliveryRepository;
}

export interface TransitDurationSummary {
  /** Number of completed trips the percentiles were computed from. */
  sampleSize: number;
  /** Median of `deliveredAt - transitStartedAt`, in milliseconds. `null` when there are no completed trips. */
  medianMs: number | null;
  /** 90th percentile (nearest-rank) of the same duration, in milliseconds. `null` when there are no completed trips. */
  p90Ms: number | null;
}

function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Nearest-rank percentile over an ascending-sorted, non-empty array. */
function nearestRank(sorted: number[], percentile: number): number {
  const rank = Math.ceil((percentile / 100) * sorted.length);
  return sorted[Math.max(0, rank - 1)]!;
}

/**
 * Creates a use case that reports the median and 90th-percentile transit time
 * for completed trips. Percentiles are used instead of an average so that a
 * small number of unusually slow trips is still visible. Incomplete trips
 * (missing either timestamp, or not yet DELIVERED) are excluded by the
 * repository and never contribute to the sample.
 */
export function createSummarizeTransitDurationsUseCase(deps: SummarizeTransitDurationsDeps) {
  return async function summarizeTransitDurations(): Promise<TransitDurationSummary> {
    const trips = await deps.deliveryRepository.listCompletedTripTimestamps();

    if (trips.length === 0) {
      return { sampleSize: 0, medianMs: null, p90Ms: null };
    }

    const durations = trips
      .map((trip) => trip.deliveredAt.getTime() - trip.transitStartedAt.getTime())
      .sort((a, b) => a - b);

    return {
      sampleSize: durations.length,
      medianMs: Math.round(median(durations)),
      p90Ms: Math.round(nearestRank(durations, 90)),
    };
  };
}
