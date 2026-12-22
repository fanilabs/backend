# Show weekday shipment demand (#858)

## Summary
Show weekday shipment demand — implemented as a pure application-layer operation with a focused test
and a published interface schema, keeping persistence behind module ports.

## Changes
- `src/modules/analytics/application/weekday-shipment-demand.ts` (new): show weekday shipment demand.
- `src/modules/analytics/application/weekday-shipment-demand.spec.ts` (new): focused tests for the acceptance condition.
- `src/modules/analytics/interface/schemas.ts`: request/result schemas.
- `docs/API_REFERENCE.md`: documented the operation.

## Acceptance criteria
- [x] Chain creation timestamps are converted before assigning weekdays.
- [x] Published schema describes inputs, result and validation errors.

## Validation
Unit tests included; not executed here (node_modules not installed).

closes #858
