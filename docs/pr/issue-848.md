# Expose the oldest unprocessed event per contract (#848)

## Summary
Expose the oldest unprocessed event per contract — implemented as a pure application-layer operation with a focused test
and a published interface schema, keeping persistence behind module ports.

## Changes
- `src/modules/indexer/application/oldest-unprocessed-event.ts` (new): expose the oldest unprocessed event per contract.
- `src/modules/indexer/application/oldest-unprocessed-event.spec.ts` (new): focused tests for the acceptance condition.
- `src/modules/indexer/interface/schemas.ts`: request/result schemas.
- `docs/API_REFERENCE.md`: documented the operation.

## Acceptance criteria
- [x] Contracts with an empty backlog have no oldest event.
- [x] Published schema describes inputs, result and validation errors.

## Validation
Unit tests included; not executed here (node_modules not installed).

closes #848
