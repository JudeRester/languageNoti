# Pilot Run Closure — 2026-08-19

Status: historical — closed incomplete/revise

This tracked, redacted record closes the `2026-08-19` through `2026-08-25` Asia/Seoul pilot boundary. It preserves the conclusions and integrity hashes needed to check the ignored local evidence without committing Telegram or database identifiers.

## Result

- Represented dates: 1/7 (`2026-08-19` only).
- Delivery: one intended batch, one attempt, one successful send, zero failed or unrecorded outcomes.
- Exposure events: six; opened zero.
- Review sessions and answers: zero.
- Duplicate-send, allowed-window, and max-pings violations: zero.
- `2026-08-20` through `2026-08-25`: no batch, daily-state, Review, or operator evidence; these dates are unrepresented rather than inferred as inactive or stopped.
- Minimum exposure dates: 1/4 required.
- Final user feedback: absent.
- Decision: `revise`; M6 remains incomplete and another run is not authorized under the former manual arrangement.

## Evidence Integrity

The source evidence remains under the ignored local directory `evidence/mvp-20260819-073815-m6-restart-20260819`. The send was executed from commit `7aaae6334ea219b8a23c7dcecfa2687004e33d03` at `2026-08-19T18:30:17+09:00`.

| Local evidence file | SHA-256 |
| --- | --- |
| `13-sender-state-immediately-before-send.txt` | `3e0c5710af2fc7299fed052729bbafece2804090e4e7523f7c1dae12f03c8b5e` |
| `13-send-once.txt` | `14d9bad39cc1cca82d58bbf7b06510d651efea345e8aef63a822bffc4495d1df` |
| `13-guarded-send-watch.log` | `905ab8b66754f6aa826e61c29539fd2b11b66c1bd80626ac0ea27df5acfd8c4c` |
| `14-sender-state-after-send.txt` | `fc2a0fc3e866a8f97b742c54b805aa1a05913c00f8acbb8cc18d6ff923f87794` |
| `14-post-send-redacted.txt` | `db866a08807584147fa6b83fadfca87327848f555b14c87e142e595b7f76373e` |
| `15-20260826-run-reconciliation-redacted.txt` | `b2bb6ab57aa1a2c65c21b3a330dbbd3eedf7528a4e5c07b23951d636a920e014` |

Recompute a local hash with:

```bash
sha256sum evidence/mvp-20260819-073815-m6-restart-20260819/<file>
```

Matching hashes prove byte identity with the evidence used for this closure; they do not make unrepresented dates complete.
