export interface WeightBandDisputeIncidenceRow {
  band: string;
  minWeightGrams: number;
  maxWeightGrams: number | null;
  deliveryCount: number;
  disputedDeliveryCount: number;
}

export interface DisputeIncidenceByWeightBandReader {
  getDisputeIncidenceByWeightBand(): Promise<WeightBandDisputeIncidenceRow[]>;
}

export interface GetDisputeIncidenceByWeightBandDeps {
  reader: DisputeIncidenceByWeightBandReader;
}

/**
 * Groups deliveries into fixed weight ranges and counts linked disputes in each range.
 * Each delivery is counted once (disputed if any dispute row exists for it).
 * All configured ranges are returned, including zero-dispute ranges.
 */
export function createGetDisputeIncidenceByWeightBandUseCase(deps: GetDisputeIncidenceByWeightBandDeps) {
  return async function getDisputeIncidenceByWeightBand() {
    return deps.reader.getDisputeIncidenceByWeightBand();
  };
}
