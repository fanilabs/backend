# Look up indexed events by transaction hash (#844)

## Summary
Look up indexed events by transaction hash — implemented as a pure application-layer operation with a focused test
and a published interface schema, keeping persistence behind module ports.

## Changes
- `src/modules/indexer/application/find-events-by-transaction.ts` (new): look up indexed events by transaction hash.
- `src/modules/indexer/application/find-events-by-transaction.spec.ts` (new): focused tests for the acceptance condition.
- `src/modules/indexer/interface/schemas.ts`: request/result schemas.
- `docs/API_REFERENCE.md`: documented the operation.

## Acceptance criteria
- [x] Identical hashes on different networks remain isolated.
- [x] Published schema describes inputs, result and validation errors.

## Validation
Unit tests included; not executed here (node_modules not installed).

closes #844
