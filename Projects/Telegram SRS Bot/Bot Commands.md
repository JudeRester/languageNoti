# Bot Commands

Status: active

## Approved multilingual command extension

Status: draft — approved, not implemented

- `/start`는 UI 언어, 학습 언어, 뜻 언어를 확인한다.
- `/language`는 현재 active 학습 profile을 보여준다.
- `/language switch <code>`는 기본적으로 다음 사용자 로컬 학습일부터 profile을 전환한다.
- `/add word - meaning`은 active profile의 manual custom sense를 추가한다.
- `/add word`는 corpus sense 검색 경로로 사용한다.
- corpus 검색 결과의 영어 gloss fallback은 사용자가 미리 동의한 경우에만 표시한다.
- 같은 lemma의 다른 sense는 별도 항목으로 추가할 수 있다.

현재 구현 명령 목록과 동작은 아래 기존 v0.1 계약을 따른다.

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

The read-only action preserves the original word-card text, removes its inline action buttons, and acknowledges the persisted open with a short callback alert. It must not replace the card body.

Quick Review is optional. Starting it replaces the source exposure card with the hidden-meaning recall prompt, so no visible copy of the source meanings remains in that message.

- Review CTA must replace the source exposure card; an edit failure must not fall back to a new reply that leaves source meanings visible.
- Because Exposure already showed the meanings before the CTA, this is an immediate post-exposure recall signal, not proof of recall before first meaning exposure.

- If replacement fails, the bot sends only a callback retry alert; the persisted source Review session is reused on the next tap and no duplicate session or question reply is created.

Deferral controls such as 30 minutes, 1 hour, and today pass remain a later UX decision unless promoted into the MVP gate.

## Review Callback Buttons

Review actions:

- `Hint`
- `I knew it`
- `Not sure`
- `Show again`
- `Stop`

Review response time is valid only inside a user-initiated review session.
