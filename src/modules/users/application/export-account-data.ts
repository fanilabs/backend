import type {
  NotificationPreferenceReader,
  NotificationPreferenceRecord,
  UserReader,
  WalletAddressRepository,
  WalletAddressRecord,
} from '../domain/index.js';
import { UserNotFoundError } from '../domain/index.js';

/** Version of the exported account data document. Bump on any breaking shape change. */
export const ACCOUNT_DATA_EXPORT_VERSION = 1;

export interface ExportAccountDataDeps {
  userReader: UserReader;
  walletAddressRepository: WalletAddressRepository;
  notificationPreferenceReader: NotificationPreferenceReader;
}

export interface ExportAccountDataInput {
  userId: string;
}

export interface ExportAccountDataResult {
  version: typeof ACCOUNT_DATA_EXPORT_VERSION;
  exportedAt: Date;
  profile: {
    id: string;
    email: string;
    role: string;
    emailVerifiedAt: Date | null;
    createdAt: Date;
  };
  wallets: Array<Pick<WalletAddressRecord, 'id' | 'address' | 'isPrimary' | 'verifiedAt'>>;
  preferences: {
    notifications: Array<Pick<NotificationPreferenceRecord, 'eventType' | 'disabled'>>;
  };
}

/**
 * Creates a use case that assembles the signed-in user's account data
 * (profile, linked wallets, notification preferences) into one versioned
 * document. Only explicitly whitelisted fields are copied, so credentials,
 * token hashes and other accounts' records never leave this function.
 */
export function createExportAccountDataUseCase(deps: ExportAccountDataDeps) {
  return async function exportAccountData(
    input: ExportAccountDataInput,
  ): Promise<ExportAccountDataResult> {
    const user = await deps.userReader.findById(input.userId);
    if (!user) {
      throw new UserNotFoundError();
    }

    const [wallets, preferences] = await Promise.all([
      deps.walletAddressRepository.findByUserId(input.userId),
      deps.notificationPreferenceReader.findByUserId(input.userId),
    ]);

    return {
      version: ACCOUNT_DATA_EXPORT_VERSION,
      exportedAt: new Date(),
      profile: {
        id: user.id,
        email: user.email,
        role: user.role,
        emailVerifiedAt: user.emailVerifiedAt,
        createdAt: user.createdAt,
      },
      wallets: wallets.map((wallet) => ({
        id: wallet.id,
        address: wallet.address,
        isPrimary: wallet.isPrimary,
        verifiedAt: wallet.verifiedAt,
      })),
      preferences: {
        notifications: preferences.map((preference) => ({
          eventType: preference.eventType,
          disabled: preference.disabled,
        })),
      },
    };
  };
}
