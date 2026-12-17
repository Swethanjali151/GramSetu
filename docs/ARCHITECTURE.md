# GramSetu Architecture

> **Notice:** Independent prototype. Not an official government portal. All departments, villages, officers, and media contacts are fictional seed data.

## System Flow

```mermaid
flowchart LR
    Citizen["Citizen UI (Telugu, Hindi, English)"] -->|"Submit / Track Complaint (Zod validated)"| API["Next.js App Router API Routes"]
    Officer["Officer Dashboard"] -->|"View Queue & Update Status"| API
    Admin["Admin Dashboard"] -->|"Analytics & Per-Category SLA Config"| API

    API -->|"Read / Write + Audit Trail"| DB["Supabase (Postgres)"]
    DB -->|"Overdue Complaints & Category SLA Rules"| Scheduler["Escalation Scheduler"]
    Scheduler -->|"Assign Next Tier & Log Audit"| DB
    Scheduler -->|"Assignment / Escalation Events"| Notifier["Notification Service"]
    Scheduler -->|"Past Level 6 Disclosure Trigger"| Media["Media Notifier (Factual Press-Note Drafts)"]
    Media -->|"Opted-in Media Contacts (No PII unless consented)"| OptedIn["Opted-in Media Feed"]
```

## Key Architectural Principles

1. **Configurable Escalation SLAs**: Per-category durations across Levels 1–6 (defaulting to 7, 7, 7, 45, 60, and 30 days) are stored in Postgres, never hardcoded.
2. **Privacy by Default**: Citizen identity is omitted from public tracking pages and media press-note drafts unless explicit consent is recorded.
3. **Factual Media Disclosures**: Media alerts generated after Level 6 timeout contain only verified system facts (category, mandal-level location, dates, and escalation counts).
4. **Low-Literacy & Accessibility First**: Mobile-first screens, large tap targets, icon-backed actions, voice input, keyboard navigation, and labeled inputs in Telugu, Hindi, and English.
