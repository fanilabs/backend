import type { UserReader, WalletAddressRepository } from '../domain/index.js';
import { UserNotFoundError } from '../domain/index.js';

export interface GetMyProfileDeps {
  userReader: UserReader;
  walletAddressRepository: WalletAddressRepository;
}

export interface GetMyProfileInput {
  userId: string;
}

export interface GetMyProfileResult {
  id: string;
  email: string;
  role: string;
  emailVerifiedAt: Date | null;
  defaultOrigin: string | null;
  createdAt: Date;
  wallets: Array<{ id: string; address: string; isPrimary: boolean; label: string | null; verifiedAt: Date | null }>;
}

/** Creates a use case that retrieves a user's profile and linked wallet addresses. */
export function createGetMyProfileUseCase(deps: GetMyProfileDeps) {
  return async function getMyProfile(input: GetMyProfileInput): Promise<GetMyProfileResult> {
    const user = await deps.userReader.findById(input.userId);
    if (!user) {
      throw new UserNotFoundError();
    }

    const wallets = await deps.walletAddressRepository.findByUserId(input.userId);

    return {
      ...user,
      wallets: wallets.map((wallet) => ({
        id: wallet.id,
        address: wallet.address,
        isPrimary: wallet.isPrimary,
        label: wallet.label,
        verifiedAt: wallet.verifiedAt,
      })),
    };
  };
}
