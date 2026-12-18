import type { RecoveryCodeGenerator, RecoveryCodeRepository } from '../domain/index.js';

export const RECOVERY_CODE_COUNT = 10;

export interface RegenerateRecoveryCodesDeps {
  recoveryCodeRepository: RecoveryCodeRepository;
  recoveryCodeGenerator: RecoveryCodeGenerator;
}

export interface RegenerateRecoveryCodesInput {
  userId: string;
}

export interface RegenerateRecoveryCodesResult {
  /** Plaintext codes — returned once and never stored. */
  codes: string[];
}

/**
 * Creates the regenerate-recovery-codes use case.
 *
 * Replaces the signed-in user's whole recovery-code set. The old set is
 * invalidated in the same write, so a code from a previous set can never be
 * redeemed after this returns.
 */
export function createRegenerateRecoveryCodesUseCase(deps: RegenerateRecoveryCodesDeps) {
  return async function regenerateRecoveryCodes(
    input: RegenerateRecoveryCodesInput,
  ): Promise<RegenerateRecoveryCodesResult> {
    const codes = deps.recoveryCodeGenerator.generate(RECOVERY_CODE_COUNT);
    const codeHashes = codes.map((code) => deps.recoveryCodeGenerator.hash(code));
    await deps.recoveryCodeRepository.replaceAllForUser(input.userId, codeHashes);
    return { codes };
  };
}
