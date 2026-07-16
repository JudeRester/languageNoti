# M72 Post-Pilot Metrics Audit

Status: draft

## Purpose

Make the post-pilot audit check the M21 metric query files that support M46 final review.

M71 intentionally left M21 files `34` through `37` out of pre-M20 DB evidence because those metrics are only meaningful after the 7-day pilot. M72 adds them to the post-pilot evidence path.

## Behavior

`scripts/audit-evidence-pack.sh` now supports:

```bash
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS" --require-pilot-metrics
```

The `post-pilot` profile now includes `--require-pilot-metrics`.

## Required Files

`--require-pilot-metrics` checks:

- `34-active-days.txt`
- `35-delivery-reliability.txt`
- `36-review-completion.txt`
- `37-backlog-trend.txt`

## Boundary

M72 checks file presence and non-empty output only.

It does not parse metric correctness, query PostgreSQL, decide pilot success, or replace M46/M6 human review.

These files are post-pilot inputs. They are not required by `pre-m42`, `pre-m20`, or `db-evidence`.
