# Preview an indexer replay range (#852)

## Summary
An operator deciding whether to replay needs to estimate the affected range
before writing state. This adds a read-only preview that counts candidate events
and reports the first and last matching positions.

## Changes
- `src/modules/indexer/application/preview-replay-range.ts` (new): pure,
  non-mutating function returning `candidateCount`, `firstLedger`, `lastLedger`.
- Spec verifies the result and that the input is unchanged.
- Query/response schemas and API reference updated.

## Acceptance criteria
- [x] Preview leaves checkpoints, event state and read models untouched (unit test asserts no mutation).
- [x] Published schema describes inputs, result and validation errors.
- [x] Persistence stays behind application ports.

## Validation
Unit test included; not executed here (dependencies not installed).

closes #852
