export interface AuditActionDayCountRow {
  /** UTC calendar day, `YYYY-MM-DD`. */
  day: string;
  count: number;
}

export interface AuditActivityByDayReader {
  /**
   * Counts audit-log rows whose `createdAt` falls in the half-open UTC window
   * `[from, to)`, grouped by UTC day. Days with no rows are omitted; the use
   * case fills them in as zero.
   */
  countByUtcDay(window: { from: Date; to: Date }): Promise<AuditActionDayCountRow[]>;
}
