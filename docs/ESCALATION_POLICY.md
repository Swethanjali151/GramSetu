# GramSetu Escalation Policy (`docs/ESCALATION_POLICY.md`)

> **Notice:** Independent prototype. Not an official government portal. All officers, departments, villages, and SLA data are fictional seed values.

## Why a Time-Bound Escalation Ladder?

Citizens in rural areas often do not know which department handles a broken handpump, transformer outage, or ration card denial. When local complaints stall with no timeline, villagers travel long distances to meet senior leaders directly. GramSetu enforces **automated, transparent, time-bound escalation**:

1. Every grievance enters at **Level 1** (the lowest responsible field officer for that village/mandal and department).
2. If resolved locally, senior tiers are never disturbed.
3. If unaddressed past the configured deadline (`now() > due_at`), the system escalates automatically up the chain with an immutable audit trail (`grievance_events`).

---

## Default Escalation Ladder (Configurable Per Category)

All durations are stored in the Postgres `escalation_policies` table (`(category_id, level, sla_days, notes)`) and are editable per category by Department/Super Admins—never hardcoded.

| Level | Authority Tier            | Default SLA | Rationale                                                                                          |
| ----- | ------------------------- | ----------- | -------------------------------------------------------------------------------------------------- |
| **1** | Village / Field Officer   | **7 days**  | Fast local inspection and quick repairs (handpumps, streetlights, potholes).                       |
| **2** | Mandal / Block Supervisor | **7 days**  | Intervenes when village staff lack equipment, spares, or coordination.                             |
| **3** | District Officer          | **7 days**  | Allocates district budgets, contractors, or cross-mandal engineering teams.                        |
| **4** | Head of Department (HoD)  | **45 days** | Handles systemic tenders, policy exceptions, and major capital works.                              |
| **5** | Minister's Office         | **60 days** | Executive portfolio oversight when departmental resolution stalls.                                 |
| **6** | Chief Minister's Office   | **30 days** | Final administrative review before public accountability disclosure.                               |
| **7** | **`public_disclosure`**   | After L6    | Listed on **Pending Too Long**; generates a factual media alert draft (human-approved by default). |

---

## Fairness & Accountability Rules

- **Reminders at 50% and 90%**: Automated idempotent reminder events notify the assigned officer halfway through and at 90% of each level's SLA.
- **Department Admin Fallback**: If no officer row exists for the next level in a jurisdiction subtree, escalation falls back to the department's `dept_admin` so no complaint drops into a void.
- **`need_info` SLA Pause**: When an officer requests clarification (`need_info`), `sla_paused_at` freezes the timer. When the citizen replies, `due_at` is extended by the exact paused duration.
- **Resolution & 15-Day Reopen Window**: Any officer resolving a grievance stops escalation and notifies the citizen. Citizens can confirm (`closed`) or reopen within **15 days**—reopening restarts at the **current level** (not back to Level 1).
- **Supporter Priority**: Duplicate complaints merged via _"Support this existing complaint"_ increase `supporter_count`, raising batch escalation priority (`supporter_count DESC, due_at ASC`).
- **Moderation Safeguard**: Complaints flagged for abuse or spam are excluded from `Pending Too Long` and `media_alerts` until cleared by an admin.
