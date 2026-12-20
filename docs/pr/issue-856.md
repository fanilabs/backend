# Calculate driver workload concentration (#856)

## Summary
Operations needs to know whether a small number of drivers carry most of the
completed workload. This adds a concentration metric with deterministic tie
handling and the total sample size.

## Changes
- `src/modules/analytics/application/driver-workload-concentration.ts` (new):
  ranks drivers by completed count (ties broken by id ascending), returning
  `topNShare`, `topDriverShare` and `totalCompleted`.
- Spec covers ties, shares and the empty case.
- Schema and API reference updated.

## Acceptance criteria
- [x] Deterministic tie handling and total sample size returned (unit test).
- [x] Published schema documents inputs and results.
- [x] Persistence stays behind application ports.

## Validation
Unit test included; not executed here (dependencies not installed).

closes #856
