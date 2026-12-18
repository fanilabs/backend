import type {
  EscrowParticipantRole,
  EscrowReportReader,
  EscrowStatus,
} from '../domain/index.js';

export interface GetWalletStatementDeps {
  escrowReportReader: EscrowReportReader;
}

export interface WalletStatementRow {
  chainDeliveryId: bigint;
  token: string;
  amount: bigint;
  status: EscrowStatus;
  createdAtChain: Date;
  /** Every role the wallet holds on this escrow — never empty. */
  roles: EscrowParticipantRole[];
}

/**
 * Builds a wallet's escrow statement: one row per escrow the wallet takes part
 * in, carrying all of the wallet's matching roles on that escrow. A wallet that
 * is both sender and driver on one escrow gets a single row with both roles.
 */
export function createGetWalletStatementUseCase(deps: GetWalletStatementDeps) {
  return async function getWalletStatement(address: string): Promise<WalletStatementRow[]> {
    const escrows = await deps.escrowReportReader.findEscrowsForWallet(address);
    return escrows.map((escrow) => {
      const roles: EscrowParticipantRole[] = [];
      if (escrow.senderAddress === address) roles.push('SENDER');
      if (escrow.recipientAddress === address) roles.push('RECIPIENT');
      if (escrow.driverAddress === address) roles.push('DRIVER');
      return {
        chainDeliveryId: escrow.chainDeliveryId,
        token: escrow.token,
        amount: escrow.amount,
        status: escrow.status,
        createdAtChain: escrow.createdAtChain,
        roles,
      };
    });
  };
}
