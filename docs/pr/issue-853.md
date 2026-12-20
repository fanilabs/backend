# Detect newly observed event topics (#853)

## Summary
New event signatures can indicate contract changes existing projections do not
recognize. This adds a pure detector that records the first ledger of each
`(contract, topic)` signature for operator review.

## Changes
- `src/modules/indexer/application/detect-newly-observed-topics.ts` (new): pure
  function that sorts by ledger and keeps only the earliest observation per
  signature; a `previouslyKnown` set suppresses already-recorded topics.
- `.../detect-newly-observed-topics.spec.ts` (new): tests first-seen retention
  across repeats and suppression of known topics.
- `src/modules/indexer/interface/schemas.ts`: response schema.
- `docs/API_REFERENCE.md`: documented the operation.

## Acceptance criteria
- [x] Repeated occurrences do not reset the first-seen position (unit test).
- [x] The published schema describes the result.
- [x] Persistence access stays behind application ports (pure function, no DB access).

## Validation
`npx vitest run src/modules/indexer/application/detect-newly-observed-topics.spec.ts`
— not run here (node_modules not installed); tests are self-contained.

closes #853
