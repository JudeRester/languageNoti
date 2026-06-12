# M56 Review Transition Guard

Status: draft

## Purpose

Prevent review callbacks from showing successful progress when the review session state transition was not recorded.

Review answers are durable side effects. After an answer is saved, the service must still confirm that the session advanced to the next sequence or moved to completed status before the Telegram UI reports next question or completion.

## Behavior

For `rv:a:*` callbacks:

- duplicate or stale answer saves still return stale handling
- if answer save succeeds but `setCurrentSequence` fails, the service returns stale instead of showing the next question
- if the final answer save succeeds but `completeSession` fails, the service returns stale instead of showing a completion summary

For `rv:e:*` callbacks:

- if abandoning the session cannot be recorded, the service returns stale instead of showing a completion summary

## Rationale

The Prisma review repository returns boolean results for session transitions based on affected row count. A false result means the session is no longer an active row that can be advanced, completed, or abandoned.

Ignoring that result can make Telegram show state that PostgreSQL did not record. M56 keeps the user-visible review state aligned with DB evidence.

## Boundary

M56 does not roll back a saved answer if the later session transition fails.

It only prevents the bot from presenting the next question or completion summary as confirmed. A future stronger design could combine answer save and session transition in a single repository transaction.
