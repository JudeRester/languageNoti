# M60 Runtime Evidence Precheck

Status: draft

## Purpose

Give the operator one short command to check whether it is worth starting runtime evidence capture.

M60 does not replace runtime evidence. It only summarizes blockers before creating or filling an evidence pack.

## Command

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\runtime-evidence-precheck.ps1
```

JSON output:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\runtime-evidence-precheck.ps1 -Json
```

## Checks

The precheck verifies:

- git is available and HEAD is readable
- `git status --porcelain` is clean
- `evidence/` is ignored
- required repo files exist, including `package.json`, `.env.example`, `docker-compose.yml`, `prisma/schema.prisma`, runtime evidence scripts, and evidence docs
- `static-contract-audit.ps1` required checks pass
- `preflight-diagnostics.ps1` required checks pass

If all required checks pass, it prints the next `new-evidence-run.ps1` and `capture-runtime-evidence.ps1` commands.

After M63, failing checks can include a `Next:` action in text output and an `action` field in JSON output. These actions are operator hints only.

Evidence folders created after M61 also keep a copy of the precheck output:

- `00-runtime-evidence-precheck.txt`
- `00-runtime-evidence-precheck.json`
- `00-runtime-evidence-precheck-exit-codes.txt`

After M79, an existing evidence folder can refresh those files and regenerate `RUNTIME-BLOCKERS.md`:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath $evidence
```

## Boundary

This is blocker triage only.

It does not run Prisma migrations, build, tests, Telegram smoke, PostgreSQL SQL evidence, M18, M20, or M6.
