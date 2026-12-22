# Track daily unique delivery participants (#859)

## Summary
Track daily unique delivery participants — implemented as a pure application-layer operation with a focused test
and a published interface schema, keeping persistence behind module ports.

## Changes
- `src/modules/analytics/application/daily-unique-participants.ts` (new): track daily unique delivery participants.
- `src/modules/analytics/application/daily-unique-participants.spec.ts` (new): focused tests for the acceptance condition.
- `src/modules/analytics/interface/schemas.ts`: request/result schemas.
- `docs/API_REFERENCE.md`: documented the operation.

## Acceptance criteria
- [x] A wallet occupying several roles counts once per day.
- [x] Published schema describes inputs, result and validation errors.

## Validation
Unit tests included; not executed here (node_modules not installed).

closes #859
