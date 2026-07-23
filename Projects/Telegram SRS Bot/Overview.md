# Telegram SRS Word-Learning Bot

Status: active

## Product

Telegram 알림 안에서 단어를 가볍게 읽고, 사용자가 원할 때만 짧은 Review를 시작하는 학습 봇이다.

```text
Vocabulary -> daily plan -> Exposure -> optional Review
           -> persisted result -> carryover/priority -> next plan
```

v0.1의 목표는 고급 SRS 최적화가 아니라 한 명의 사용자에게 안전하고 반복 가능한 알림 학습 루프를 증명하는 것이다.

## Principles

- Exposure는 읽기만 해도 충분하다.
- Review는 Exposure CTA를 누른 뒤에만 시작한다.
- 반응시간은 Review 문항 안에서만 측정한다.
- 사용자 local date와 허용 시간대를 지킨다.
- 계획·발송·답변은 중복 실행에 안전해야 한다.
- carryover와 backlog는 죄책감을 유발하지 않고 폭주하지 않아야 한다.
- AI 기능은 v0.1 범위에서 제외한다.

## v0.1 Defaults

| Setting | Default |
| --- | --- |
| Timezone | Asia/Seoul |
| Daily target | 10 words |
| Allowed window | 09:00-21:00 |
| Max pings/day | 2 |
| Batch size | automatic, 3-8 |
| Review entry | Exposure `3개만 점검` CTA |
| Review size | 3 items |

## User Surface

- Start/help: `/start`, `/help`
- Vocabulary: `/add`, `/remove`, `/list`
- Status/settings: `/today`, `/settings`
- Notification control: `/pause`, `/resume`
- Compatibility alias: `/archive`
- Exposure callbacks: read-only and start Review
- Review callbacks: hint, known, unsure, show again, and stop

There is no standalone `/review` command in v0.1.

## Current Position

- M0-M5 product capabilities and M7-M13 technical slices implemented
- Gates A-H pass for the fixed-timezone one-user pilot scope
- M6 in progress; M42 Yellow and M20 GO, with Day 1 recorded and six remaining local dates
- user active and bot polling available; Day 1 sent six items at 18:30 KST with sender risk 0
- same-commit real plan/send/exposure/callback evidence and sender reconciliation complete
- recurring scheduling disabled until M33

## Out Of Scope

- AI-generated examples or questions
- advanced SRS optimization
- web dashboard
- social/ranking/payment features
- public multi-user rollout
- automatic recurring scheduling before readiness approval

## References

- [MVP Spec](./MVP%20Spec.md)
- [MVP Milestones](./MVP%20Milestones.md)
- [Implementation Plan](./Implementation%20Plan.md)
- [Verification Gates](./Verification%20Gates.md)
- [Technical Architecture](./Technical%20Architecture.md)
- [Current Readiness Snapshot](../../docs/m38-mvp-readiness-snapshot.md)
