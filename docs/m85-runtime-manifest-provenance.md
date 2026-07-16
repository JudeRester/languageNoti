# M85 Runtime Manifest Provenance

Status: draft

## Goal

Prevent runtime evidence packs from passing when `runtime-capture-manifest.json` was copied from another evidence folder or captured from a different commit.

## Change

`scripts/capture-runtime-evidence.sh` now records the current git commit in `runtime-capture-manifest.json` as `commit`.

`scripts/audit-evidence-pack.sh` now fails when:

- manifest `commit` is missing, malformed, or different from `commit.txt`
- manifest `evidencePath` is missing or different from the audited evidence folder

## Why

M82 made the manifest gate-relevant. That means the manifest itself must be tied to the same evidence folder and commit as the rest of the pack. Otherwise, copied command files or a copied manifest could make a mixed evidence pack look coherent.

## Verification

Use the static contract audit:

```bash
./scripts/static-contract-audit.sh
```

Use M37 JSON output on a synthetic evidence pack with a mismatched manifest commit or evidence path and inspect:

- `runtime manifest commit`
- `runtime manifest evidence path`

After M86, those failures also produce targeted `nextActions` that tell the operator to keep manifests tied to the same evidence folder and commit.
