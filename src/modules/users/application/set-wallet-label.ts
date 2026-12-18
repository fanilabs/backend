import type { WalletAddressRepository } from '../domain/index.js';
import { WalletNotFoundError } from '../domain/index.js';

export function createSetWalletLabelUseCase(deps: { walletAddressRepository: WalletAddressRepository }) {
  return async (input: { userId: string; walletId: string; label: string | null }) => {
    const label = input.label?.trim() || null;
    const wallet = await deps.walletAddressRepository.setLabel(input.userId, input.walletId, label);
    if (!wallet) throw new WalletNotFoundError();
    return wallet;
  };
}
