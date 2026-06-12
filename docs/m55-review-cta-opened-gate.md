# M55 Review CTA Opened Gate

Status: draft

## Purpose

Keep review CTA state aligned with exposure-open evidence.

M18 expects the review CTA path to mark `exposure_events.opened_at` before starting review. Before M55, the review CTA path called `markBatchOpened` but ignored a false result and could still start review.

## Behavior

For `ex:r:<batchId>` callbacks:

- load review items for the sent batch and Telegram user
- mark the batch as opened
- start review only if marking opened succeeds
- return a stale notification response if marking opened fails

Already-opened batches can still continue because `markBatchOpened` treats a valid sent owner batch as success even if no rows need updating.

## Boundary

M55 does not change the review session model or duplicate-session policy.

It only prevents review start when the exposure-open write cannot be confirmed.

A future stronger shape could combine owner validation, opened marking, and review item loading in one repository transaction.
