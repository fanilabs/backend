import type {
  DeliveryParticipationCounts,
  DeliveryParticipationReader,
  WalletAddressRepository,
} from '../domain/index.js';

export interface GetDeliveryParticipationSummaryDeps {
  walletAddressRepository: WalletAddressRepository;
  deliveryParticipationReader: DeliveryParticipationReader;
}

export interface GetDeliveryParticipationSummaryInput {
  userId: string;
}

/**
 * Creates a use case that counts the deliveries a user takes part in, grouped
 * by role (sender, recipient, driver), across all of the user's currently
 * verified wallets. Wallets that are not verified are excluded.
 */
export function createGetDeliveryParticipationSummaryUseCase(
  deps: GetDeliveryParticipationSummaryDeps,
) {
  return async function getDeliveryParticipationSummary(
    input: GetDeliveryParticipationSummaryInput,
  ): Promise<DeliveryParticipationCounts> {
    const wallets = await deps.walletAddressRepository.findByUserId(input.userId);
    const addresses = wallets
      .filter((wallet) => wallet.verifiedAt !== null)
      .map((wallet) => wallet.address);

    return deps.deliveryParticipationReader.countByRole(addresses);
  };
}
