import type { AmountBand, EscrowReportReader } from '../domain/index.js';

export interface CountEscrowsByAmountBandDeps {
  escrowReportReader: EscrowReportReader;
}

export interface CountEscrowsByAmountBandInput {
  token: string;
  bands: AmountBand[];
}

export interface AmountBandCount extends AmountBand {
  count: number;
}

/**
 * Counts escrows of a single token falling into each caller-specified band.
 * Bands are lower-inclusive and upper-exclusive; overlap is rejected by the
 * request schema before this use case runs. Results follow the input order.
 */
export function createCountEscrowsByAmountBandUseCase(deps: CountEscrowsByAmountBandDeps) {
  return async function countEscrowsByAmountBand(
    input: CountEscrowsByAmountBandInput,
  ): Promise<AmountBandCount[]> {
    const counts = await deps.escrowReportReader.countEscrowsByAmountBands(
      input.token,
      input.bands,
    );
    return input.bands.map((band, index) => ({
      lower: band.lower,
      upper: band.upper,
      count: counts[index] ?? 0,
    }));
  };
}
