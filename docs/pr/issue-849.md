# Export indexed events for a ledger interval (#849)

## Summary
Incident analysts need a reproducible event sample without direct database
access. This adds a bounded, ordered NDJSON export that preserves ledger
precision.

## Changes
- `src/modules/indexer/application/export-events-ndjson.ts` (new): pure export
  with an explicit upper bound (`limit`, max 1000), ledger ordering and string
  ledger values to avoid precision loss.
- Spec covers bounding, ordering and precision beyond 2^53.
- Query schema and API reference updated with validation errors.

## Acceptance criteria
- [x] Ledger precision is preserved and an explicit upper bound enforced (unit tests).
- [x] Published schema describes inputs, result and validation errors.
- [x] Persistence stays behind application ports (pure function).

## Validation
Unit tests included; not executed here (dependencies not installed).

closes #849
