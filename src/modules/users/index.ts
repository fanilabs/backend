import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { PrismaClient } from '@prisma/client';
import {
  createConfirmWalletLinkUseCase,
  createCreateRecipientAddressUseCase,
  createGetMyProfileUseCase,
  createListRecipientAddressesUseCase,
  createListWalletsUseCase,
  createRequestWalletLinkChallengeUseCase,
  createSetDefaultOriginUseCase,
  createSetPrimaryWalletUseCase,
  createSetWalletLabelUseCase,
  createUnlinkWalletUseCase,
} from './application/index.js';
import {
  createJwtChallengeService,
  createPrismaRecipientAddressRepository,
  createPrismaUserReader,
  createPrismaWalletAddressRepository,
  createPrismaWalletLinkNotifier,
  createStellarSignatureVerifier,
} from './infrastructure/index.js';
import { createNotificationJobScheduler } from '../notifications/infrastructure/index.js';
import { createUsersRoutes } from './interface/routes.js';

export function createUsersModule(prisma: PrismaClient): FastifyPluginAsyncZod {
  const userReader = createPrismaUserReader(prisma);
  const userPreferencesRepository = createPrismaUserPreferencesRepository(prisma);
  const walletAddressRepository = createPrismaWalletAddressRepository(prisma);
  const recipientAddressRepository = createPrismaRecipientAddressRepository(prisma);
  const challengeService = createJwtChallengeService();
  const signatureVerifier = createStellarSignatureVerifier();
  const walletLinkNotifier = createPrismaWalletLinkNotifier(
    prisma,
    createNotificationJobScheduler(),
  );

  const useCases = {
    getMyProfile: createGetMyProfileUseCase({ userReader, walletAddressRepository }),
    setDefaultOrigin: createSetDefaultOriginUseCase({ userReader, userPreferencesRepository }),
    requestWalletLinkChallenge: createRequestWalletLinkChallengeUseCase({
      walletAddressRepository,
      challengeService,
    }),
    confirmWalletLink: createConfirmWalletLinkUseCase({
      walletAddressRepository,
      challengeService,
      signatureVerifier,
      walletLinkNotifier,
    }),
    listWallets: createListWalletsUseCase({ walletAddressRepository }),
    unlinkWallet: createUnlinkWalletUseCase({ walletAddressRepository }),
    setPrimaryWallet: createSetPrimaryWalletUseCase({ walletAddressRepository }),
    setWalletLabel: createSetWalletLabelUseCase({ walletAddressRepository }),
  };

  return createUsersRoutes(useCases);
}
