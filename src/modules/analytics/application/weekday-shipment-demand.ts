const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'] as const;
export function weekdayShipmentDemand(
  createdAtChain: readonly string[],
  timeZone: string,
): Array<{ weekday: string; count: number }> {
  const counts: Record<string, number> = {};
  for (const ts of createdAtChain) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long' }).formatToParts(new Date(ts));
    const day = parts.find((p) => p.type === 'weekday')?.value ?? 'Sunday';
    counts[day] = (counts[day] ?? 0) + 1;
  }
  // Emit all seven weekdays so an empty day is visible as zero.
  return DAYS.map((weekday) => ({ weekday, count: counts[weekday] ?? 0 }));
}
