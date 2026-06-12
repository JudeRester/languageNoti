# M28 Implementation Log

Status: implemented, pending runtime verification

## 2026-06-12

Added the MVP vocabulary removal slice.

## Goal

Let the user remove words from active planning without deleting learning history.

## Completed Work

- Added `/remove <term>` command handling.
- Added `/archive <term>` as an internal alias.
- Added `parseRemoveCommand`.
- Added `VocabularyRepository.archiveVocabulary`.
- Implemented archive behavior for Prisma and in-memory repositories.
- `/list` and `/today` active counts exclude archived vocabulary.
- `/add` reactivates an archived duplicate term and updates its meaning.
- Added command-service, parser, and Prisma repository tests.
- Updated bot command docs and M18 smoke checklist.

## Design Notes

- Removal is a soft delete: `vocabulary_items.status` changes from `active` to `archived`.
- Matching uses the same normalized term rule as `/add`.
- Archived words are excluded from future planning because planner candidate loading only reads active vocabulary.
- Existing scheduled exposure batches and review snapshots may still include a removed word. M28 documents this and leaves immediate scheduled-batch cleanup out of scope.
- Re-adding a removed term restores the same vocabulary row to `active` instead of creating a duplicate row.

## Not Yet Verified

The local workspace still does not expose `node` or `npm`, so the new tests have not been executed here.

## Next Work

1. Run `npm test` in CI or a real Node/npm runtime.
2. Run M18 smoke including `/remove`, `/list`, and re-add before planning.
3. Decide later whether removal should also skip already scheduled unsent batch items.
