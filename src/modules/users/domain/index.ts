export type {
  UserRecord,
  UserRole,
  WalletAddressRecord,
  WalletLinkAction,
  WalletLinkEventRecord,
} from './entities.js';
export type {
  UserReader,
  WalletAddressRepository,
  WalletLinkHistoryReader,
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
