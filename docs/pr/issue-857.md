# Report delivery cancellation rates by category (#857)

## Summary
Report delivery cancellation rates by category — implemented as a pure application-layer operation with a focused test
and a published interface schema, keeping persistence behind module ports.

## Changes
- `src/modules/analytics/application/cancellation-rate-by-category.ts` (new): report delivery cancellation rates by category.
- `src/modules/analytics/application/cancellation-rate-by-category.spec.ts` (new): focused tests for the acceptance condition.
- `src/modules/analytics/interface/schemas.ts`: request/result schemas.
- `docs/API_REFERENCE.md`: documented the operation.

## Acceptance criteria
- [x] A category with no deliveries has an explicit empty denominator.
- [x] Published schema describes inputs, result and validation errors.

## Validation
Unit tests included; not executed here (node_modules not installed).

closes #857
