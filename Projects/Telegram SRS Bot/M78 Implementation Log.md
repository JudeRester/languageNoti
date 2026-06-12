# M78 Implementation Log

Status: completed

## Summary

Aligned operator-facing M42/M20 decision templates with M77 callback smoke evidence requirements.

## Changes

- Added explicit `38-exposure-once.txt`, `39-exposure-callback-smoke.*`, `40-review-callback-smoke.*`, and `exposure-callback` audit requirements to M42 and M20 guidance.
- Updated generated `M42-OPERATOR-MATRIX.md` and `M20-DECISION.md` templates.
- Made `pre-m42` and `pre-m20` evidence audit profiles require exposure-once evidence.
- Made wildcard evidence checks reject empty files.
- Extended static contract audit to guard the new operator callback evidence requirements.

## Verification

- PowerShell parser checks for changed scripts.
- Static contract audit.
- Evidence audit profile checks for exposure-once and callback smoke requirements.

## Remaining Gate

MVP remains no-go until these are collected on a real runtime machine:

- Node/npm/PostgreSQL/Telegram runtime evidence
- exposure-once and callback smoke evidence
- M42 operator matrix
- M20 go/no-go decision
- 7-day pilot evidence
