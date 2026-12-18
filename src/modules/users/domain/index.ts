export type {
  RecipientAddressRecord,
  UserRecord,
  UserRole,
  WalletAddressRecord,
} from './entities.js';
export type {
  RecipientAddressRepository,
  UserReader,
  UserPreferencesRepository,
  WalletAddressRepository,
  ChallengeService,
  VerifiedChallenge,
  SignatureVerifier,
  WalletLinkNotifier,
} from './ports.js';
export {
  UserNotFoundError,
  WalletAlreadyLinkedError,
  WalletNotFoundError,
  ForbiddenWalletAccessError,
  InvalidWalletChallengeError,
  InvalidWalletSignatureError,
  ChallengeExpiredError,
} from './errors.js';
