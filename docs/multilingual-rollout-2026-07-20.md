# Multilingual Learning Rollout Record

Status: historical rollout record — implementation and synthetic canary complete; its M20 no-go was superseded by the scoped 2026-07-23 GO decision

Date: 2026-07-20

## Outcome

D-01 through D-08 are implemented in the application and live PostgreSQL schema. The German-Korean corpus is loaded only as an internal `shadow` release. A synthetic one-user canary completed the real database path without calling Telegram. The real pilot user remains `paused`, has no learning rows, and has a German-to-Korean profile scheduled for the next local date, 2026-07-21.

This rollout does not change M20 to go. A real Telegram send still requires a clean, same-commit evidence run and explicit resume authorization. The corpus seed also remains blocked from user display until external human review.

Subsequent status: the required real same-commit evidence was completed on 2026-07-22 and the owner accepted M20 GO on 2026-07-23 for one manually monitored `Asia/Seoul` user. The corpus display restriction and recurring-scheduler restriction remain unchanged.

## Eight Completed Steps

1. Environment and database state checked. Linux/Bash and host PostgreSQL 16 remain canonical; Docker is optional.
2. A custom-format backup was created and restored into an isolated PostgreSQL 16 server. `users` and `user_settings` row hashes matched before and after the learning-data reset.
3. Disposable vocabulary, exposure, review, and daily-state rows were reset in one transaction. One user and one settings row were preserved.
4. Additive migrations created `LearningProfile`, sense-aware learning-item fields, language/release snapshots, Review phases, corpus catalog tables, active/scheduled profile constraints, and corpus release immutability protection.
5. `/language`, next-local-date switching, and explicit English fallback opt-in were implemented. `MULTILINGUAL_PROFILES_ENABLED` gates the user-facing command; full rollback uses the previous app release against the additive schema.
6. Review now follows recall response → meaning reveal → Next. Duplicate recall and Next callbacks are idempotent, and prompt/reveal/advance timestamps are stored.
7. A 24-lexeme/30-sense German-Korean release was built and imported twice. The first import inserted 1 release, 24 lexemes, 30 senses, 60 glosses, and 30 examples; the second import performed zero inserts. All Korean glosses and examples remain `unreviewed` and no `VocabularyItem` was created.
8. A synthetic live-DB one-user canary planned and recorded one three-word German batch, used a fake Telegram adapter, completed three pre-reveal Review answers, verified all snapshots, and cascade-deleted the synthetic user. External Telegram message count was zero.

## Database and Runtime Evidence

- Backup: `backups/languageNoti/language_noti_pre_multilingual_20260720T090210Z.dump` outside Git
- Backup SHA-256: `bf5f02d72ddf2ae5d55678886da1b3aadaf7a32049ec51d3d3c7db62cfc8cec0`
- Restore rehearsal: 1 user, 1 settings row, 9 vocabulary rows, 4 exposure batches, and 4 review answers restored
- Rollback rehearsal: the previous committed application preflight passed against the migrated restored database
- Live migrations: 6 applied, 0 unresolved
- Automated tests: 31 files, 167 tests passed
- Static contract audit: 0 failures, 0 warnings
- Live preflight: `ok: true`
- Live sender pause check: attempted 0, sent 0, unrecorded 0, `no_due_batch: true`
- Bot: restarted with multilingual profiles enabled
- Pilot user: `paused`; active compatibility profile `und -> und`; scheduled profile `de -> ko` effective 2026-07-21; English fallback off
- Pilot learning rows after cleanup: vocabulary 0, batches 0, reviews 0
- Shadow corpus: 1 release, 30 senses, 0 reviewed glosses

## Independent Review

The review-only agent initially returned `NO-GO` for live canary because restore rehearsal, sender/profile race protection, Review intermediate state, corpus review truthfulness, and rollback proof were missing. The rollout added or verified each item:

- isolated backup restore and exact preservation hashes;
- user-row locking, one pending switch, stale profile batch skipping, and sender profile/revision revalidation;
- persisted Review response phases and timestamps;
- explicit `unreviewed`, `externalHumanReview: false`, `internal`/`shadow` corpus gates;
- feature-off and previous-commit preflight against the migrated restored database;
- synthetic rather than external Telegram canary while the user remains paused.

## Remaining Gates

- A qualified external reviewer must approve Korean glosses, German examples, sense boundaries, and any CEFR display before a new user-display release is created.
- M42/M20 still need a clean same-commit real Telegram evidence pack with explicit authorization to resume.
- Recurring scheduling remains disabled until M33 is accepted.
- D-09 through D-15 remain pending product decisions.
