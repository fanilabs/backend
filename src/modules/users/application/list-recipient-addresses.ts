import type { RecipientAddressRecord, RecipientAddressRepository } from '../domain/index.js';

export interface ListRecipientAddressesDeps {
  recipientAddressRepository: RecipientAddressRepository;
}

export interface ListRecipientAddressesInput {
  userId: string;
}

/**
 * Creates a use case that lists the entries in the user's private address book.
 * @param deps - The repository used to retrieve the user's entries.
 */
export function createListRecipientAddressesUseCase(deps: ListRecipientAddressesDeps) {
  return async function listRecipientAddresses(
    input: ListRecipientAddressesInput,
  ): Promise<RecipientAddressRecord[]> {
    return deps.recipientAddressRepository.findByUserId(input.userId);
  };
}
