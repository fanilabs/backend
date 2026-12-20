# Estimate in-transit cargo weight (#855)

## Summary
Trip counts alone do not capture the freight currently moving. This adds a
per-category sum of `weightGrams` for in-transit deliveries, excluding anything
already delivered.

## Changes
- `src/modules/analytics/application/current-in-transit-weight.ts` (new): pure
  aggregation over `IN_TRANSIT` rows only; delivered/pending rows are excluded.
- `.../current-in-transit-weight.spec.ts` (new): verifies delivered shipments
  leave the total immediately.
- Schema and API reference updated.

## Acceptance criteria
- [x] Delivered shipments immediately leave the current load total (unit test).
- [x] Published schema documents the result.
- [x] Persistence stays behind application ports.

## Validation
Unit test included; not executed here (dependencies not installed).

closes #855
