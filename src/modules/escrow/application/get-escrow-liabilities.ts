import type { EscrowRepository, TokenLiability } from '../domain/index.js';

export interface GetEscrowLiabilitiesDeps {
  escrowRepository: EscrowRepository;
}

/**
 * Creates the use case behind outstanding-liability reporting: locked and
 * disputed principal per token, for finance reconciliation. Each token is
 * reported in its own units and is never summed with another token.
 */
export function createGetEscrowLiabilitiesUseCase(deps: GetEscrowLiabilitiesDeps) {
  return async function getEscrowLiabilities(): Promise<TokenLiability[]> {
    return deps.escrowRepository.sumOutstandingByToken();
  };
}
