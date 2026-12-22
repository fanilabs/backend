/** Currently in-transit cargo weight (grams) grouped by category. */
export interface WeightRow {
  status: string;
  category: string;
  weightGrams?: number | string | null;
}

export function currentInTransitWeightByCategory(
  rows: readonly WeightRow[],
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const row of rows) {
    // A delivered shipment is no longer part of the current load.
    if (row.status.toUpperCase() === 'DELIVERED') continue;
    if (row.status.toUpperCase() !== 'IN_TRANSIT') continue;
    const weight = Number(row.weightGrams ?? 0);
    if (!Number.isFinite(weight)) continue;
    totals[row.category] = (totals[row.category] ?? 0) + weight;
  }
  return totals;
}
