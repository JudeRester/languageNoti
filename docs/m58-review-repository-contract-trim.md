# M58 Review Repository Contract Trim

Status: draft

## Purpose

Keep the service-facing review repository contract aligned with the M57 atomic answer path.

After M57, `ReviewService.answer` no longer advances or completes sessions with separate repository calls. The answer save contract carries the transition intent and the Prisma adapter applies that transition in the answer transaction.

## Change

The `ReviewRepository` interface no longer exposes:

- `setCurrentSequence`
- `completeSession`

Concrete repository classes may still keep those public methods for adapter-level tests and future diagnostics, but `ReviewService` does not depend on them.

`setSessionStatus` remains in the interface because start-session expiry handling, hint expiry handling, and abandon still use it as a single status transition.

## Boundary

M58 does not remove concrete adapter methods or change persistence behavior.

It only narrows the service-level contract so future service work follows the M57 answer-save-plus-transition path.
