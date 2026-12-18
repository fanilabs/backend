import type { UserRecord, WalletAddressRecord, WalletLinkEventRecord } from './entities.js';

export interface UserReader {
  findById(id: string): Promise<UserRecord | null>;
}

export interface WalletAddressRepository {
  findById(id: string): Promise<WalletAddressRecord | null>;
  findByAddress(address: string): Promise<WalletAddressRecord | null>;
  findByUserId(userId: string): Promise<WalletAddressRecord[]>;
  create(input: {
    userId: string;
    address: string;
    isPrimary: boolean;
    verifiedAt: Date;
  }): Promise<WalletAddressRecord>;
  remove(id: string): Promise<void>;
  setPrimary(userId: string, walletId: string): Promise<WalletAddressRecord>;
}

/**
 * Read side of wallet link history. Events are written by the
 * {@link WalletAddressRepository} adapter in the same transaction as the
 * wallet create/remove they describe, so history can't drift from wallet rows.
 */
export interface WalletLinkHistoryReader {
  findByUserId(userId: string): Promise<WalletLinkEventRecord[]>;
}

export interface VerifiedChallenge {
  userId: string;
  address: string;
  jti: string;
}

/**
 * Stateless wallet-ownership challenge, the same "signed short-TTL token"
 * pattern as auth's email-verification/password-reset tokens (see
 * docs/AUTHENTICATION.md) rather than a dedicated database table — the
 * challenge string itself *is* what the client signs with their wallet.
 */
export interface ChallengeService {
  issueWalletLinkChallenge(userId: string, address: string): string;
  verifyWalletLinkChallenge(challenge: string): VerifiedChallenge;
  consumeChallenge(jti: string): Promise<boolean>;
}

/**
 * Verifies an ed25519 signature against a Stellar public key (`G...`
 * address) — the same primitive SEP-10 web-auth is built on. Proves address
 * ownership without the backend ever touching a private key.
 */
export interface SignatureVerifier {
  verify(address: string, message: string, signatureBase64: string): boolean;
}
