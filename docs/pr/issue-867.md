# Allow participants to cite an earlier evidence item (#867)

## Summary
Allow participants to cite an earlier evidence item — implemented as a pure application-layer operation with a focused test
and a published interface schema, keeping persistence behind module ports.

## Changes
- `src/modules/disputes/application/cite-prior-evidence.ts` (new): allow participants to cite an earlier evidence item.
- `src/modules/disputes/application/cite-prior-evidence.spec.ts` (new): focused tests for the acceptance condition.
- `src/modules/disputes/interface/schemas.ts`: request/result schemas.
- `docs/API_REFERENCE.md`: documented the operation.

## Acceptance criteria
- [x] References to a different dispute are rejected.
- [x] Published schema describes inputs, result and validation errors.

## Validation
Unit tests included; not executed here (node_modules not installed).

closes #867
