# Bot Commands

Status: active

## M26 Settings Command Note

M26 implements the MVP user-facing settings slice as text commands.

Implemented forms:

```text
/settings
/settings n 10
/settings target 10
/settings window 09:00 21:00
/settings window 09:00-21:00
/settings pings 2
```

Rules:

- N/day accepts 1-50.
- Max pings/day accepts 1-5.
- Window must be same-day `HH:mm`.
- Changes affect the next planning run.
- Existing scheduled batches are not replanned by `/settings`.

Out of scope for M26:

- Batch size manual override
- Minimum ping interval changes
- Carryover toggle
- Timezone changes
- Button-based settings UI

## Commands

- `/start`: create or reopen the user profile and show the first steps.
- `/help`: show available commands.
- `/add word - meaning`: add a vocabulary item.
- `/remove word`: remove a vocabulary item from active planning.
- `/list`: show active vocabulary.
- `/today`: show today's learning state.
- `/settings`: show or change the three MVP learning settings.
- `/pause`: pause notifications.
- `/resume`: resume notifications.

Compatibility alias:

- `/archive word`: accepted as an alias for `/remove word`, but it is not part of the MVP required command list.

## /start

First-time user flow:

1. Create a user record.
2. Create default settings.
3. Show how to add a word.
4. Suggest `/settings`, `/add`, `/today`, and `/help`.

Returning user flow:

1. Reuse the existing user.
2. Show the next useful commands.

## /add

Input format:

```text
/add inevitable - impossible to avoid
```

Rules:

- The same normalized term is not duplicated for the same user.
- Missing or malformed meaning returns an input example.
- Duplicate input shows the existing item.
- If the same term was previously removed, `/add` restores it as active and updates the meaning.

## /remove

Input format:

```text
/remove inevitable
```

Rules:

- The command archives the active vocabulary item; it does not hard-delete learning history.
- Matching uses the same normalized term rule as `/add`.
- Removed words disappear from `/list` and future planning.
- Existing scheduled messages or review snapshots may still include the word.
- Re-adding the same term restores it to active planning.
- `/archive word` follows the same behavior as a compatibility alias.

## /settings

Display fields:

- N/day
- Allowed window
- Max pings/day

Update examples:

```text
/settings n 12
/settings window 09:00 21:00
/settings pings 2
```

M26 intentionally keeps `/settings` narrow. Advanced settings can be added after the MVP pilot proves the basic loop.

## /today

Display fields:

- Learning date
- Target
- Exposed count
- Reviewed count
- Carryover count
- Backlog count
- Active vocabulary count
- Notification status

## Exposure Callback Buttons

Planned/implemented callback actions:

- Start review from an exposure message
- Mark exposure as opened/read

Deferral controls such as 30 minutes, 1 hour, and today pass remain a later UX decision unless promoted into the MVP gate.

## Review Callback Buttons

Review actions:

- `Hint`
- `I knew it`
- `Not sure`
- `Show again`
- `Stop`

Review response time is valid only inside a user-initiated review session.
