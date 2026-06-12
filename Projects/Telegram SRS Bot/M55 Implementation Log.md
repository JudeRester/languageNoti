# M55 Implementation Log

Status: draft

## Goal

Require exposure-open recording before starting a review from an exposure CTA.

## Changes

- `handleExposureCallback` now checks the `markBatchOpened` result in the review CTA path.
- If marking opened fails, the handler returns a stale notification result.
- Review session creation is skipped when opened recording cannot be confirmed.
- Added unit coverage for the failed-open review CTA path.
- Added `docs/m55-review-cta-opened-gate.md`.

## Verification

- Read-only callbacks already required `markBatchOpened` success.
- Review CTA callbacks now require the same opened-state success before `startSession`.
- This aligns implementation with M18 expected DB evidence.
- Valid already-opened batches still continue because the Prisma source returns success for valid sent owner batches even when no rows need updating.

## Boundary

M55 does not change duplicate review session handling, wrong-user checks, or review answer logic.
