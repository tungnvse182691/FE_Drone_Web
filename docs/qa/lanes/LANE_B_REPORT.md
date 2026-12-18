# Lane B implementation report

- Package: Wave 7 and the Wave 8 Lane B reporting, publication, AI experiment, validation, and audit screens
- Branch: `feat/ui-v2-lane-b`
- Base before changes: `8d7aad5`
- Scope: `PublicationProgress.tsx`, `ReportingMenu.tsx`, `RiskAnalytics.tsx`, `ResearchWorkspace.tsx`, `AuditTrail.tsx`, `officeReporting.css`, and `src/features/reporting-v2/*`

## Delivered screens and API alignment

| Screen | Delivered UI | Read sources |
|---|---|---|
| PM publication | Publication grid, server cursor STT, search and sort, case detail return, filtered and true-empty states | Existing PM12 and CaseProgress read path |
| PM reports | Office report layout with ring, progress track, remaining count and metric cards | `GET /projects/{projectId}/reports/summary`, items, geometry and timeline services |
| SUP reports | Tabs, scoped forms, cards, table and detail dialog, export form, validation and error feedback | Reports summary/items plus project export list, create, detail, manifest and content |
| PM AI experiments | Research sample, server-selected dataset, work and detection, sample-size card, result track and legend | Survey task datasets, AI video, jobs, detections and candidate facts |
| SUP model inspection | Existing validation catalog and detail flow with research layout styling and empty/error states | Validation catalog and run detail endpoints |
| Audit trail | Sticky day groups, filters, STT, connected icons and detail navigation | Project reports timeline |

API reads retain authenticated role checks, project scope, server availability and reason codes. Export submission keeps CSRF, idempotency, scope and conflict handling in the existing service.

## Self-review

1. Checked each changed screen against the PM task and SUP report references. Removed page-level invented totals and preserved server `UNAVAILABLE` and `PARTIAL` states.
2. Checked Vietnamese UTC+7 display format, cursor STT behavior, true-empty versus filtered-empty messages and existing detail and back paths. Shared APIs and exports remain unchanged.

## Verification

- `npx --no-install tsc --noEmit` — passed
- `npm run build` — passed
- Focused Node tests — 39 passed
- `node docs/fe-handoff/check-s1.mjs` — passed, 7 mappings and 4 negative cases

Browser, deployment, external API and production data checks were not run.
