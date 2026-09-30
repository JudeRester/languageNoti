# M48 Implementation Log

Status: draft

## Goal

Make evidence audit profiles discoverable from the audit script so the operator can choose the right profile without relying on memory or hunting through documentation.

## Changes

- Added `-ListProfiles` to `scripts/audit-evidence-pack.ps1`.
- Allowed `-ListProfiles` to run without `-EvidencePath`.
- Centralized profile descriptions in `Get-AuditProfiles`.
- Improved unknown profile errors to point operators toward `-ListProfiles`.
- Added `docs/m48-audit-profile-discovery.md`.
- Linked the discovery command from M37, M47, README, NEXT-RUNTIME-STEPS, and generated evidence README references.

## Verification

- `-ListProfiles` should print all supported profiles and exit 0 without an evidence path.
- Existing profile audits should continue to accept `-EvidencePath` and `-Profile`.
- Unknown profiles should fail with a message that recommends `-ListProfiles`.

## Boundary

M48 does not add runtime evidence, Telegram evidence, DB evidence, M20 approval, or pilot evidence.

Runtime execution remains pending until a real machine provides Node.js, npm, Docker/PostgreSQL, network access, and a Telegram sandbox bot.
