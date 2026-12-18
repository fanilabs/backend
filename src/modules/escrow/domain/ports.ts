import type { ChainEscrowRecord, Escrow, EscrowStatus, TokenLiability } from './entities.js';

export interface EscrowStatusPatch {
  status: EscrowStatus;
  platformFee?: bigint;
  disputedBy?: string;
  disputedAt?: Date;
  releasedAt?: Date;
  refundedAt?: Date;
}

export type EscrowSecondaryOperation = (tx: unknown) => Promise<void>;

/** The read model — written exclusively by `syncEscrowFromEvent` reacting to
 * confirmed on-chain events, same rule as every other module's repository. */
export interface EscrowRepository {
  findByChainDeliveryId(chainDeliveryId: bigint): Promise<Escrow | null>;
  create(record: ChainEscrowRecord): Promise<Escrow>;
  updateStatus(
    chainDeliveryId: bigint,
    patch: EscrowStatusPatch,
    secondaryOperation?: EscrowSecondaryOperation,
  ): Promise<void>;
  /** Locked and disputed principal summed per token, one entry per token with outstanding funds. */
  sumOutstandingByToken(): Promise<TokenLiability[]>;
}

/**
 * `escrow_funded`'s event payload is `(sender, recipient, amount)` — no
 * token address — and `dispute_resolved`'s payload doesn't disambiguate
 * whether the outcome was a release or a refund (both `resolve_dispute`
 * branches emit the identical `dispute_resolved` event per
 * PHASE_1_DOMAIN_ANALYSIS.md §3). Both cases need this supplementary read
 * call to learn the actual current on-chain state.
 */
export interface EscrowContractReader {
  getEscrow(chainDeliveryId: bigint): Promise<ChainEscrowRecord>;
}

/** One released escrow as seen by fee reconciliation. `platformFee` is `null`
 * when no `escrow_released` observation has supplied a fee for it. */
export interface ReleasedEscrowFeeObservation {
  token: string;
  releasedAt: Date;
  platformFee: bigint | null;
}

export interface ReleasedEscrowFeeRange {
  /** Inclusive lower bound on `releasedAt`. */
  releasedFrom?: Date;
  /** Exclusive upper bound on `releasedAt`. */
  releasedBefore?: Date;
}

/** Read-only queries backing the reconciliation endpoints. Kept separate from
 * `EscrowRepository` so the write-side read model contract stays unchanged. */
export interface EscrowReconciliationReader {
  listReleasedFeeObservations(
    range: ReleasedEscrowFeeRange,
  ): Promise<ReleasedEscrowFeeObservation[]>;
  /** Refunded escrows ordered by `(refundedAt asc, id asc)`. */
  listRefundedEscrows(request: RefundedEscrowPageRequest): Promise<Escrow[]>;
  /** Creation and terminal timestamps of settled escrows only. Open balances
   * (`LOCKED`, `PAUSED`) are never returned. */
  listSettledEscrowTimings(): Promise<SettledEscrowTiming[]>;
  /** Chain delivery IDs with a delivery row but no escrow row, ascending.
   * Returns rows with `chainDeliveryId` strictly greater than `after`. */
  listDeliveryIdsWithoutEscrow(request: UnfundedDeliveryPageRequest): Promise<bigint[]>;
}

export interface UnfundedDeliveryPageRequest {
  limit: number;
  after?: bigint;
}

export type SettledOutcome = 'RELEASED' | 'REFUNDED';

export interface SettledEscrowTiming {
  outcome: SettledOutcome;
  createdAtChain: Date;
  /** `releasedAt` for `RELEASED`, `refundedAt` for `REFUNDED`. */
  settledAt: Date;
}

/** Position in the refund journal, after which the next page starts. */
export interface RefundJournalCursor {
  refundedAt: Date;
  id: string;
}

export interface RefundedEscrowPageRequest {
  /** Maximum rows to return. */
  limit: number;
  /** Rows strictly after this position in `(refundedAt, id)` order. */
  after?: RefundJournalCursor;
}

export interface CreateEscrowTxInput {
  senderAddress: string;
  recipientAddress: string;
  driverAddress: string;
  chainDeliveryId: bigint;
  token: string;
  amount: bigint;
}

export interface EscrowIdTxInput {
  chainDeliveryId: bigint;
}

export interface ReleaseEscrowTxInput extends EscrowIdTxInput {
  callerAddress: string;
}

export interface RefundEscrowTxInput extends EscrowIdTxInput {
  callerAddress: string;
}

/**
 * Builds unsigned XDR for `escrow_contract`'s create/release/refund calls
 * (PHASE_1_DOMAIN_ANALYSIS.md §3). Admin-only dispute resolution and
 * escrow's own `raise_dispute` are deliberately out of scope here — they
 * belong to the future `disputes` module per ARCHITECTURE.md §4, which
 * owns the full two-layer dispute/arbitration flow, not this one.
 */
export interface EscrowTransactionBuilder {
  buildCreateEscrow(input: CreateEscrowTxInput): Promise<string>;
  buildReleaseEscrow(input: ReleaseEscrowTxInput): Promise<string>;
  buildRefundEscrow(input: RefundEscrowTxInput): Promise<string>;
}

/** One `(disputedBy, token)` bucket of currently disputed (`PAUSED`) escrows.
 * `disputedBy` is `null` when the dispute was recorded without a resolvable
 * initiating wallet; such escrows are reported in their own bucket rather
 * than dropped or merged into another. */
export interface DisputedBalanceRow {
  disputedBy: string | null;
  token: string;
  disputedAmount: bigint;
  disputedCount: number;
}

/** Read-only aggregate queries over the escrow read model. Kept separate from
 * `EscrowRepository` so the per-escrow CRUD/sync port stays focused. */
export interface EscrowReportReader {
  getDisputedBalances(): Promise<DisputedBalanceRow[]>;
  /** Every escrow where `address` is the sender, recipient or driver. */
  findEscrowsForWallet(address: string): Promise<WalletEscrowRecord[]>;
  /** Escrow count per band, in the same order as `bands`. Counts every escrow
   * of `token` regardless of status. */
  countEscrowsByAmountBands(token: string, bands: AmountBand[]): Promise<number[]>;
  /** Principal in (escrow creation) and out (release / refund) per day and token. */
  getPrincipalMovementsByDay(query: PrincipalMovementQuery): Promise<PrincipalMovementRow[]>;
}

export type EscrowParticipantRole = 'SENDER' | 'RECIPIENT' | 'DRIVER';

/** An escrow in which a wallet appears in at least one participant role. */
export interface WalletEscrowRecord {
  chainDeliveryId: bigint;
  senderAddress: string;
  recipientAddress: string;
  driverAddress: string;
  token: string;
  amount: bigint;
  status: EscrowStatus;
  createdAtChain: Date;
}

/** A half-open amount interval `[lower, upper)` in token base units.
 * `upper: null` means the band has no upper bound. */
export interface AmountBand {
  lower: bigint;
  upper: bigint | null;
}

/** One day's principal movement for one token. `direction` IN = principal
 * entering escrow (escrow created), OUT = principal leaving (released or
 * refunded). `day` is the UTC calendar day formatted `YYYY-MM-DD`. */
export interface PrincipalMovementRow {
  day: string;
  token: string;
  direction: 'IN' | 'OUT';
  amount: bigint;
}

export interface PrincipalMovementQuery {
  /** Inclusive lower bound, UTC midnight of the first day. */
  from: Date;
  /** Exclusive upper bound, UTC midnight after the last day. */
  toExclusive: Date;
  token?: string;
}
