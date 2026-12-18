export type {
  NotificationEventType,
  NotificationPreferenceRecord,
  UserRecord,
  UserRole,
  WalletAddressRecord,
} from './entities.js';
export type {
  NotificationPreferenceReader,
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
