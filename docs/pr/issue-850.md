# Provide a checkpoint movement history (#850)

## Summary
A single checkpoint value cannot distinguish a long stall from a recent
restart. Checkpoint transitions are now recorded as an append-only history that
skips unchanged writes.

## Changes
- `src/modules/indexer/application/checkpoint-movement-history.ts` (new): pure
  append function that returns the history unchanged when the position repeats.
- Spec covers a transition and the unchanged-position case.
- Schema and API reference updated.

## Acceptance criteria
- [x] Repeated writes of an unchanged position create no movement entry (unit test).
- [x] Published schema describes the result and validation errors.
- [x] Persistence stays behind application ports.

## Validation
Unit test included; not executed here (dependencies not installed).

closes #850
