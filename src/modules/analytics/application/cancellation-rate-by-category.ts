export interface DeliveryRow { category: string; status: string; createdAt?: string }
export interface CategoryRate {
  category: string; created: number; cancelled: number; cancellationRate: number;
}
export function cancellationRateByCategory(rows: readonly DeliveryRow[]): CategoryRate[] {
  const cats: Record<string, { created: number; cancelled: number }> = {};
  for (const row of rows) {
    const c = cats[row.category] ?? { created: 0, cancelled: 0 };
    c.created += 1;
    if (row.status.toUpperCase() === 'CANCELLED') c.cancelled += 1;
    cats[row.category] = c;
  }
  // Categories seen only via cancellation still get an explicit denominator 0.
  return Object.entries(cats)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, v]) => ({ category, ...v, cancellationRate: v.created ? v.cancelled / v.created : 0 }));
}
