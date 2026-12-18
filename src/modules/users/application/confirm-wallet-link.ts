import type {
  ChallengeService,
  SignatureVerifier,
  WalletAddressRecord,
  WalletAddressRepository,
  WalletLinkNotifier,
} from '../domain/index.js';
import {
  ChallengeExpiredError,
  InvalidWalletChallengeError,
  InvalidWalletSignatureError,
  WalletAlreadyLinkedError,
} from '../domain/index.js';
import { logger } from '../../../shared/logger/index.js';

const log = logger.child({ module: 'confirm-wallet-link' });

export interface ConfirmWalletLinkDeps {
  walletAddressRepository: WalletAddressRepository;
  challengeService: ChallengeService;
  signatureVerifier: SignatureVerifier;
  /** Optional so callers that don't emit account notices (e.g. unit tests) can omit it. */
  walletLinkNotifier?: WalletLinkNotifier;
}

export interface ConfirmWalletLinkInput {
  userId: string;
  address: string;
  challenge: string;
  signature: string;
}

/**
 * Verifies (a) the challenge is a genuine, unexpired token issued for
 * exactly this user+address pair, and (b) the presented signature proves
 * control of the wallet's private key for that same challenge string — both
 * must hold before a wallet is ever linked.
 */
export function createConfirmWalletLinkUseCase(deps: ConfirmWalletLinkDeps) {
  return async function confirmWalletLink(
    input: ConfirmWalletLinkInput,
  ): Promise<WalletAddressRecord> {
    let verifiedChallenge;
    try {
      verifiedChallenge = deps.challengeService.verifyWalletLinkChallenge(input.challenge);
    } catch {
      throw new InvalidWalletChallengeError();
    }

    if (verifiedChallenge.userId !== input.userId || verifiedChallenge.address !== input.address) {
      throw new InvalidWalletChallengeError();
    }

    const signatureValid = deps.signatureVerifier.verify(
      input.address,
      input.challenge,
      input.signature,
    );
    if (!signatureValid) {
      throw new InvalidWalletSignatureError();
    }

    const consumed = await deps.challengeService.consumeChallenge(verifiedChallenge.jti);
    if (!consumed) {
      throw new ChallengeExpiredError();
    }

    const existing = await deps.walletAddressRepository.findByAddress(input.address);
    if (existing) {
      if (existing.userId !== input.userId) {
        throw new WalletAlreadyLinkedError(input.address);
      }
      return existing; // already linked to this same user — idempotent success
    }

    const currentWallets = await deps.walletAddressRepository.findByUserId(input.userId);
    const wallet = await deps.walletAddressRepository.create({
      userId: input.userId,
      address: input.address,
      isPrimary: currentWallets.length === 0,
      verifiedAt: new Date(),
    });

    // Reached only for a brand-new link: replays and re-confirms return above,
    // and a failed create throws before this point. A notice failure must not
    // fail the request — the wallet is already linked, and a client retry would
    // hit the idempotent branch above and never re-send the notice.
    if (deps.walletLinkNotifier) {
      try {
        await deps.walletLinkNotifier.notifyWalletLinked({
          userId: wallet.userId,
          address: wallet.address,
          linkedAt: wallet.verifiedAt ?? wallet.createdAt,
        });
      } catch (error: unknown) {
        log.error(
          { err: error, userId: wallet.userId, walletId: wallet.id },
          'Failed to enqueue wallet-linked security notice',
        );
      }
    }

    return wallet;
  };
}
