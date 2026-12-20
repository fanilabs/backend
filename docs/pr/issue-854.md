# Report pickup wait duration (#854)

## Summary
Dispatch planners need to distinguish time awaiting pickup from travel time.
This adds a pure summary of `transitStartedAt - createdAtChain` that excludes
invalid rows and reports how many were excluded.

## Changes
- `src/modules/analytics/application/summarize-pickup-wait.ts` (new): pure
  summary with sample count, excluded-missing and excluded-reversed counts,
  average and p50.
- `.../summarize-pickup-wait.spec.ts` (new): covers a valid row, a missing
  timestamp and a reversed interval.
- `src/modules/analytics/interface/schemas.ts`: response schema.
- `docs/API_REFERENCE.md`: operation documented.

## Acceptance criteria
- [x] Missing or reversed timestamps are excluded and their counts reported.
- [x] The published schema describes inputs/result/validation errors.
- [x] Persistence stays behind application ports (pure function).

## Validation
Unit test included; not executed here (dependencies not installed).

closes #854
