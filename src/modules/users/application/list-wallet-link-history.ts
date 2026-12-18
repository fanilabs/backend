import type { WalletLinkEventRecord, WalletLinkHistoryReader } from '../domain/index.js';

export interface ListWalletLinkHistoryDeps {
  walletLinkHistoryReader: WalletLinkHistoryReader;
}

export interface ListWalletLinkHistoryInput {
  userId: string;
}

/**
 * Creates a use case that returns a user's wallet link/unlink history, oldest
 * event first. Unlinked wallets appear here even though they are no longer
 * in the user's current wallet list.
 * @param deps - The reader used to load the user's wallet link events.
 */
export function createListWalletLinkHistoryUseCase(deps: ListWalletLinkHistoryDeps) {
  return async function listWalletLinkHistory(
    input: ListWalletLinkHistoryInput,
  ): Promise<WalletLinkEventRecord[]> {
    return deps.walletLinkHistoryReader.findByUserId(input.userId);
  };
}
