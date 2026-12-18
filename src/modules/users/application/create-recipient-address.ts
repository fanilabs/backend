import type { RecipientAddressRecord, RecipientAddressRepository } from '../domain/index.js';

export interface CreateRecipientAddressDeps {
  recipientAddressRepository: RecipientAddressRepository;
}

export interface CreateRecipientAddressInput {
  userId: string;
  label: string;
  address: string;
}

/**
 * Creates a use case that saves a named destination address to the user's
 * private address book. It records the entry only: it does not verify that
 * the caller controls the address and does not link it to the account's
 * wallets.
 * @param deps - The repository used to persist the entry.
 */
export function createCreateRecipientAddressUseCase(deps: CreateRecipientAddressDeps) {
  return async function createRecipientAddress(
    input: CreateRecipientAddressInput,
  ): Promise<RecipientAddressRecord> {
    return deps.recipientAddressRepository.create({
      userId: input.userId,
      label: input.label,
      address: input.address,
    });
  };
}
