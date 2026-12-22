# Show indexed event volume by ledger (#851)

## Summary
Index maintainers need to see ledger-level bursts when sizing processing
batches. This returns per-ledger counts over a bounded interval, including
ledgers with no events.

## Changes
- `src/modules/indexer/application/event-volume-by-ledger.ts` (new): pure
  function that emits every ledger in the interval, using zero for gaps.
- Spec covers the zero-count ledger case.
- Query/response schemas and API reference updated with the 1000-ledger bound.

## Acceptance criteria
- [x] A ledger with no stored events appears with zero count (unit test).
- [x] Published schema describes inputs, result and validation errors.
- [x] Persistence stays behind application ports.

## Validation
Unit test included; not executed here (dependencies not installed).

closes #851
