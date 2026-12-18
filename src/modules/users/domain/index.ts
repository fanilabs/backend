export type {
  RecipientAddressRecord,
  UserRecord,
  UserRole,
  WalletAddressRecord,
} from './entities.js';
export type {
  RecipientAddressRepository,
  UserReader,
  WalletAddressRepository,
  ChallengeService,
  VerifiedChallenge,
  SignatureVerifier,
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
