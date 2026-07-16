# M48 Audit Profile Discovery

Status: draft

## Purpose

Reduce operator error before runtime, M42, M20, and pilot evidence review by making audit profiles discoverable from the audit script itself.

M47 added named audit profiles. M48 adds a script-level listing command so the operator does not need to remember profile names or open the profile document before choosing an audit mode.

## Command

```bash
./scripts/audit-evidence-pack.sh --list-profiles
```

This command:

- prints all supported profile names
- prints PascalCase aliases
- summarizes the requirements each profile enables
- exits without requiring `--evidence-path`

## When To Use

Run `--list-profiles` before selecting an audit profile if the evidence phase is unclear.

Recommended moments:

- before the pre-M42 audit
- after exposure callback smoke, before relying on the `exposure-callback` profile
- before the final pre-M20 audit
- when sender risk appears
- during or after the 7-day pilot
- when using an older runbook and confirming the current profile names

## Boundaries

Profile discovery does not audit evidence, inspect screenshots, query PostgreSQL, or decide go/no-go.

After choosing a profile, run the normal audit with an evidence folder:

```bash
./scripts/audit-evidence-pack.sh --evidence-path $evidence --profile pre-m20
```
