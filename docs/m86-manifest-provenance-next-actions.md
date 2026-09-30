# M86 Manifest Provenance Next Actions

Status: historical — implemented

## Goal

Make M85 provenance failures actionable for the runtime operator.

## Change

`scripts/audit-evidence-pack.sh` now gives targeted next actions for:

- `runtime manifest commit`
- `runtime manifest evidence path`

Generated evidence-folder `NEXT-STEPS.md` cards now also state that `runtime-capture-manifest.json` must record the same evidence folder path and commit as the evidence pack.

## Why

Commit or evidence-path mismatches usually mean the evidence pack was mixed across runs, folders, or commits. The repair is not to edit the manifest by hand; the operator should recreate the evidence folder or rerun capture from the exact audited folder and commit.

## Verification

Use the static contract audit:

```bash
./scripts/static-contract-audit.sh
```

Use M37 JSON output on synthetic commit/path mismatch fixtures and inspect `nextActions`.
