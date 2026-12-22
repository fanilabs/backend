export interface ParticipantRow {
  createdAt: string; sender: string; recipient: string; driver: string | null;
}
export interface DailyParticipants { day: string; uniqueWallets: number }
export function dailyUniqueParticipants(rows: readonly ParticipantRow[]): DailyParticipants[] {
  const byDay = new Map<string, Set<string>>();
  for (const row of rows) {
    const day = new Date(row.createdAt).toISOString().slice(0, 10); // UTC day
    const set = byDay.get(day) ?? new Set<string>();
    for (const wallet of [row.sender, row.recipient, row.driver]) {
      if (wallet) set.add(wallet.toLowerCase());
    }
    byDay.set(day, set);
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([day, set]) => ({ day, uniqueWallets: set.size }));
}
