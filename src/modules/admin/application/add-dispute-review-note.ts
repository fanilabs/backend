import type {
  DisputeReviewNote,
  DisputeReviewNoteRepository,
  UserRoleRepository,
} from '../domain/index.js';
import { DisputeNotFoundError } from '../domain/index.js';

export interface AddDisputeReviewNoteDeps {
  disputeReviewNoteRepository: DisputeReviewNoteRepository;
  userRoleRepository: UserRoleRepository;
}

export interface AddDisputeReviewNoteInput {
  actorId: string;
  chainDeliveryId: bigint;
  body: string;
}

/**
 * Attaches a private, timestamped review note to a dispute. The author is the
 * acting admin, and `authorLabel` is that admin's own email, looked up here
 * rather than taken from the request, so authorship can't be spoofed.
 */
export function createAddDisputeReviewNoteUseCase(deps: AddDisputeReviewNoteDeps) {
  return async function addDisputeReviewNote(
    input: AddDisputeReviewNoteInput,
  ): Promise<DisputeReviewNote> {
    const actor = await deps.userRoleRepository.findById(input.actorId);

    const note = await deps.disputeReviewNoteRepository.add({
      chainDeliveryId: input.chainDeliveryId,
      authorId: input.actorId,
      authorLabel: actor?.email ?? input.actorId,
      body: input.body,
    });
    if (!note) throw new DisputeNotFoundError();

    return note;
  };
}
