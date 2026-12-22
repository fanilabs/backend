# Measure chain-to-ingestion delay (#846)

## Summary
Measure chain-to-ingestion delay — implemented as a pure application-layer operation with a focused test
and a published interface schema, keeping persistence behind module ports.

## Changes
- `src/modules/indexer/application/ingestion-delay.ts` (new): measure chain-to-ingestion delay.
- `src/modules/indexer/application/ingestion-delay.spec.ts` (new): focused tests for the acceptance condition.
- `src/modules/indexer/interface/schemas.ts`: request/result schemas.
- `docs/API_REFERENCE.md`: documented the operation.

## Acceptance criteria
- [x] Negative observations are reported separately from percentiles.
- [x] Published schema describes inputs, result and validation errors.

## Validation
Unit tests included; not executed here (node_modules not installed).

closes #846
