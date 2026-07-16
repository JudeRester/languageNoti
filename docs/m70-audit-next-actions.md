# M70 Audit Next Actions

Status: draft

## Purpose

Make failed evidence audits easier to act on without weakening any MVP gate.

M70 adds a concise next-action summary to `scripts/audit-evidence-pack.sh` when required evidence failures are present.

## Behavior

The audit still decides pass/fail exactly as before:

- required `fail` checks make the audit fail
- optional checks remain optional context
- warnings remain warnings
- `--warn-only` still prints failures without returning a failing exit code

When required failures exist, the text output now adds:

```text
Next actions for required failures:
- npm install: Run npm install on the real runtime machine and capture 01-npm-install.txt. (docs/m36-runtime-evidence-capture.md)
```

JSON output includes the same information as `nextActions`.

After M83, manifest flag failures also get specific next actions:

- `send manifest flag`: rerun runtime capture with `--include-send --fail-on-sender-risk`
- `exposure once manifest flag`: rerun runtime capture with `--include-exposure-once`

## Boundary

The next-action summary is operator guidance only.

It does not replace runtime capture, Prisma validation, migration execution, build, tests, Telegram smoke, M42 review, M20 approval, or pilot evidence.

It is based only on required audit failures. Optional precheck summaries, static contract summaries, and warning-only context are not promoted into gate failures.
