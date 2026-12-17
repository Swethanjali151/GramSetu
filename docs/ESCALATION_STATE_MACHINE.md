# GramSetu Escalation State Machine

```mermaid
stateDiagram-v2
    [*] --> Open_L1 : Citizen submits & routed

    state "Active SLA (L1 -> L2 -> L3 -> L4 HoD -> L5 Minister -> L6 CM)" as Active {
        [*] --> Open
        Open --> InProgress : Officer starts work
        InProgress --> Open : Reassigned on escalation
    }

    Active --> Active : 50% / 90% elapsed -> reminder event (idempotent)
    Active --> Active : now > due_at & level < 6 -> Escalate to L(n+1) or dept_admin fallback

    Active --> NeedInfo : Officer requests info (sla_paused_at = now)
    NeedInfo --> InProgress : Citizen replies (due_at += paused_duration, sla_paused_at = null)

    Active --> PublicDisclosure : now > due_at & level == 6 (create 1 factual media alert draft)
    PublicDisclosure --> [*] : Shown on Pending Too Long board

    Active --> Resolved : Officer resolves (stops escalation, starts 15-day window)
    NeedInfo --> Resolved : Officer resolves

    Resolved --> Closed : Citizen confirms resolution
    Resolved --> Open : Citizen reopens within 15 days (restarts at current_level, logs 'reopened')
    Closed --> [*]
```
