# RoadGuard Web PM/Sup Master Spec Implementation Plan

> For agentic workers. Use superpowers:executing-plans after review. Each task ends at a reviewable checkpoint.

**Goal:** Implement the attached RoadGuard Web PM/Sup UI and performance specification while preserving all current business behavior, data, API contracts, authorization, security, and existing functionality.

**Architecture:** Keep UI work and performance work in separate tracks and commits. UI tasks change presentation, tokens, layout, responsive behavior, and accessibility only. Performance tasks change measured read paths, uploads/media, mutation reconciliation, rendering, memory, and prefetch only when evidence supports the change. Each task has a baseline, focused regression checks, a rollbackable commit, and a review gate.

**Tech stack:** React 19, TypeScript, Vite, TailwindCSS, TanStack Query v5, Axios, Zustand, React Router DOM v7, MapLibre.

**Spec source:** C:/Users/Admin/Downloads/RoadGuard-Web-PM-Sup-Master-Spec-UI-Performance.md

## How the attached document is interpreted

The attachment is the normative UI and performance specification. Its preserved appendices contain historical prompts and reports. Those appendices are evidence and context, not new commands to replay. The current request is to turn the specification into this implementation plan and task breakdown. Business rules continue to come from AGENTS.md, docs/specs/17_10, docs/contracts/openapi.json, and the live source and guard behavior.

## Global constraints

- Read AGENTS.md, spec17_10, OpenAPI, FE API catalog, caller, DTO and service before editing.
- Keep API, DTO, payload, role, auth, CSRF, validation, status, ETag/version, Idempotency-Key, journal, receipt and GET reconciliation unchanged.
- Do not modify Backend, Mobile, database, storage, proxy or deployment.
- Do not infer data, endpoints, permissions, status, GPS, progress, trends or counts from the mockup.
- Do not use mock data. API errors remain errors, real empty responses remain empty states, null remains distinct from zero.
- Do not use cache to replace permission checks, preflight, ETag/version, receipt or mandatory readback.
- Drop or ignore responses from an old account, role, project, video, job, attempt or scope.
- Keep server data out of localStorage and IndexedDB as a performance cache.
- UI changes and performance changes use separate commits and branches where the checkpoint requires.
- Do not merge into hoang before user acceptance.

## Current baseline

- Repository: tungnvse182691/FE_Drone_Web.
- Current checkout: perf/pm-sup-loading.
- Current HEAD: b54979962708cf6603b757d20d49e3aa6c1a9115.
- origin/perf/pm-sup-loading points to the same SHA.
- artifacts/ is existing untracked WIP and must remain untouched.
- Existing performance commits cd1ad0a and b549799 must be reviewed and reused, not redone.
- The master spec says the performance track is paused. UI work starts at UI-0. Performance tasks start only at the performance checkpoint.

---

## Task UI-0 — Inventory, baseline and branch checkpoint

**Read:** AGENTS.md, src/App.tsx, src/components/layout/Sidebar.tsx, src/components/layout/Header.tsx, src/components/ui/ToastContainer.tsx, src/design-tokens.ts, src/index.css, tailwind.config.js, package.json, all direct route components and their services.

**Create after approval:** artifacts/roadguard-ui-performance-inventory.json and artifacts/roadguard-ui-baseline.md.

- [ ] Record full SHA, branch, upstream, working tree, Vite profile, server profile and running processes.
- [ ] Build a route matrix with aliases, component, tabs, modal, action, API/service, role guard, validation, loading/error/empty state, deep link and screenshot case.
- [ ] Record business behavior before and after. The business-change column must remain no.
- [ ] Capture real screenshots at 1920x1080 and 1366x768 for shell, calendar, dashboard, list, detail, modal, loading, empty and error.
- [ ] Measure cold navigation, F5 and warm navigation for PM and Supervisor. Record First Business Data, Functional Ready, Full Data Ready, critical/total/duplicate GET, canceled requests, Queueing/Stalled, TTFB, bytes, errors and timeouts.
- [ ] Run npx tsc --noEmit, npm run build -- --mode ubuntu, git diff --check and node --test tests/*.test.mjs. Record failures without changing source in this task.

**Review gate:** Complete route/action inventory, real baseline evidence, preserved WIP, and explicit missing fixtures.

## Task UI-1 — Design tokens and app shell

**Modify only presentation:** src/design-tokens.ts, src/index.css, tailwind.config.js, src/pages/(pm)/PMLayout.tsx, src/pages/(sup)/SupLayout.tsx, src/components/layout/Sidebar.tsx, src/components/layout/Header.tsx, src/components/ui/PanelKit.tsx, src/components/ui/Button.tsx, src/components/ui/ToastContainer.tsx.

- [ ] Apply the approved Warm Minimalism tokens. Main values are bg-app #FEFAF7, bg-sidebar #FEF5EF, surface #FFFFFF, accent-soft #FEE9D5, accent-action #C44D0A, text #241D19, border #EADFD7, focus #A94109.
- [ ] Use the existing Roboto weights. Do not add fonts or replace the real logo.
- [ ] Standardize spacing, radius, focus-visible, disabled, table, modal, drawer, overflow, reduced-motion and responsive rules.
- [ ] Preserve menu order, aliases, header actions, notifications, account actions, logout, force-password routing and role guards.
- [ ] Do not change labels, handlers, state, API or business guards.

**Checks:** Screenshots, keyboard navigation, accessible names, contrast, 1440x900, 1366x768, 1280x720, narrow layout, auth, F5, role switch, toast, modal and route smoke.

**Commit:** ui: apply approved warm minimalism shell tokens

**Review gate:** Shell presentation, contrast, keyboard behavior and action matrix are unchanged.

## Task UI-2 — Drone survey calendar

**Modify presentation:** src/pages/(pm)/SurveyRequests.tsx, src/pages/(sup)/SurveyRequests.tsx when distinct, src/pages/(pm)/surveys/SurveyOccurrenceSchedule.tsx, SurveyHeader.tsx, SurveyKpiCards.tsx, SurveyTable.tsx, SurveyRecordDetailModal.tsx, SurveyRecordActions.tsx.

**Read contract and guards:** src/api/services/surveyPlanningService.ts, surveyActions.ts, surveyWarrantySchedule.ts, surveyCreateCommands.ts, fieldTaskService.ts.

- [ ] Keep real records, PLAN/TASK/occurrence, parent/child, record kind, project scope, filters, search, pagination, KPI and deep links.
- [ ] Present day, week, month and list views from the same source. Week starts Monday, display timezone is Asia/Ho_Chi_Minh, and dueAt is never turned into flight time.
- [ ] Keep records without timestamps in list or an un-timed group. Do not invent events, tasks, occurrences, Operator assignments or progress.
- [ ] Preserve create, assign, postpone, retry, dataset/AI navigation and role/status guards.
- [ ] Clear selected detail on scope changes and keep deep links valid. Do not duplicate PLAN and TASK.
- [ ] Use local CSS Grid or existing utilities. Do not add a calendar library, drag/drop, resize, duplicate, delete or empty-cell creation without an existing contract and handler.

**Checks:** PM/Sup fixture parity, day/week/month/list, month/year boundaries, overlapping events, cross-day events, missing time, timezone, F5, back/forward, deep link, project/role changes, late response, 401/403/500, empty and readback after mutation.

**Commit:** ui: present survey missions in calendar views

**Review gate:** Record set, grouping, filters, permissions, actions and PLAN/TASK/occurrence meaning are identical.

## Task UI-3 — Dashboards, projects, routes and segments

**Modify presentation:** src/pages/(pm)/PMDashboard.tsx, src/pages/(sup)/SupDashboard.tsx, src/pages/(pm)/ProjectList.tsx, src/pages/(pm)/ProjectOverview.tsx, src/pages/(pm)/AlignmentSegments.tsx, src/pages/(pm)/alignment/AlignmentHeader.tsx, AlignmentSidebar.tsx, AlignmentMap.tsx, AlignmentMapLegend.tsx, AsBuiltPanel.tsx, MapPublicationPanel.tsx.

**Read:** dashboardService.ts, supDashboardService.ts, projectService.ts, projectServerFacts.ts, projectPublishedSegments.ts, alignmentService.ts.

- [ ] Keep KPI source, unit, null, zero, availability and period. Do not invent trends, percentages, forecasts, risk scores or progress.
- [ ] Keep project scope, project names, business-code search behavior, geometry, versions, ETags, map layers, segment selection, draft/published status and save/publish guards.
- [ ] Reorganize overview and alignment into the approved grid/master-detail patterns without removing maps, timeline, geometry, width profile, slab/gap controls or actions.
- [ ] Preserve partial, permission, loading, empty, retry and local-draft states.

**Checks:** Project and route switches, all-project scope, F5, role switch, late response, map resize/fullscreen, geometry, segment and publish/save guard checks.

**Commit:** ui: align dashboard project and segment layouts

**Review gate:** No map, geometry, form, selector, KPI, action or guard is lost.

## Task UI-4 — AI, reports, defects, FIELD and offline

**Modify presentation:** src/pages/(pm)/DroneMissionAIReview.tsx, src/pages/(pm)/drone-review/MissionViewport.tsx, DetectionFrame.tsx, src/pages/(pm)/AIReviewInbox.tsx, src/pages/(pm)/ai-review/*.tsx, src/pages/(pm)/DefectDetailVerify.tsx, src/pages/(pm)/defect-verify/*.tsx, src/pages/(pm)/FieldTasks.tsx, src/pages/(pm)/OfflineCoordination.tsx.

**Read or modify mapping only with proof:** surveyService.ts, aiRunDetailService.ts, sourceVideoService.ts, reportMatchingService.ts, fieldTaskReadService.ts, fieldTaskService.ts, offlineCoordinationService.ts.

- [ ] Preserve dataset/work/job/attempt, detection/candidate/frame, bbox, telemetry meaning, GPS drone, positionStatus, classification, versions, filters and decision guards.
- [ ] Keep GPS drone separate from road-defect coordinates. Never infer road position from bbox, nearest telemetry, route centerline or task GPS.
- [ ] Preserve report/evidence matching, cursors, GPS missing/manual path, FIELD source-task, effective submission, GPS per image, currentRepair, review/final/supplement, offline scope, journal and permissions.
- [ ] Organize media/evidence as master-detail without changing image grouping, video playback, bbox mapping, object URLs or actions.
- [ ] Keep loading, error, empty, partial and insufficient-source states visible.

**Checks:** AI first frame and detection, bbox resize, telemetry null/zero/missing, scope changes and late responses, case/evidence changes, possible-match pagination, FIELD submission/review/final and offline permissions.

**Commit:** ui: organize ai case and field evidence views

**Review gate:** AI, evidence, bbox, GPS, FIELD guards, decision and source data remain identical.

## Task UI-5 — Normal, FastTrack, repair and acceptance

**Modify presentation:** src/pages/(pm)/RepairProposals.tsx, src/pages/(pm)/FastTrackDispatch.tsx, src/pages/(pm)/fast-track/*, src/pages/(pm)/AssignCrew.tsx, src/pages/(sup)/ProposalApprovalDetail.tsx, src/pages/(sup)/AcceptanceList.tsx, src/pages/(sup)/EvidenceCloseoutDetail.tsx, related proposal and acceptance presentation components.

**Read:** formalRepairScope.ts, repairWorkflowService.ts, repairService.ts, fastTrackService.ts, fieldTaskActions.ts, acceptanceService.ts, repairItemActions.ts.

- [ ] Preserve Normal/FastTrack eligibility, policy/checklist, defect/package/item/task identity, active/completed conflicts, preflight, 409, receipt, concurrency, journal and role permissions.
- [ ] Display API-provided names and real business codes. Never derive codes from UUIDs.
- [ ] Keep forms, validation, quantities, materials, deadlines, evidence, review, approval, acceptance, currentRepair and sign-off guards.
- [ ] Use list/master-detail layouts while retaining blocking warnings, missing-source states and real status.

**Checks:** PM create/send, Supervisor approve/reject, scope conflict, 409, rejected/reassign task, acceptance images and measurements, history, sign-off, role/project/package/item changes, F5, late response, 401/403/429.

**Commit:** ui: organize repair and acceptance workflows

**Review gate:** Guard, payload, receipt, version, acceptance and sign-off semantics are unchanged.

## Task UI-6 — Auth, profile, personnel, notifications, audit, retention, reports and research

**Modify presentation:** auth pages, src/pages/(pm)/ProfilePage.tsx, src/pages/(sup)/PersonnelManagement.tsx, src/pages/(sup)/system-control/*.tsx, notification hubs, src/pages/(sup)/AuditTrail.tsx, risk analytics, reports, retention, research and profile screens.

**Read:** authService.ts, notificationService.ts, notificationSupervisorService.ts, projectReportingService.ts, retentionService.ts, researchSourceService.ts, personnelService.ts.

- [ ] Preserve WebSession cookies, CSRF, force-password-change, route roles, logout, renew and 401 behavior.
- [ ] Keep notification recipient scope, unread count, cursor, mark-read, ACK, assignment, source link and metadata. Opening a notification never acknowledges business receipt.
- [ ] Keep timeline actor USER/SYSTEM/UNKNOWN, PARTIAL/reasonCodes, cursor/cursor_invalid, project scope and verified event mapping.
- [ ] Keep retention warranty dates, hold/delete guard, approval and per-project status.
- [ ] Keep reports/risk fields, units, null/zero, baseline coverage, filters, segment table, map, history and export.
- [ ] Keep research annotations, coordinate meaning, draft state, create/save guards and role permissions.

**Checks:** Login, force-password, F5, role switch, 401/403, notification actions, timeline partial/cursor, retention guard, report filters/export and research annotation interactions.

**Commit:** ui: organize admin reporting notification and research views

**Review gate:** Auth, role, notification, timeline, retention, reporting and research action matrices are unchanged.

## Task UI-7 — Accessibility, animation, responsive and full UI regression

**Modify only affected files from UI-1 through UI-6.**

- [ ] Keep light transitions, reduced-motion and cleanup. Use GSAP only with measured benefit.
- [ ] Check WCAG 2.2 AA contrast, focus-visible, keyboard, aria labels, modal focus trap, Esc, scroll containers, text overflow and responsive layout.
- [ ] Do not use animation to delay loading or hide errors.
- [ ] Capture real screenshots at 1920x1080, 1440x900, 1366x768, 1280x720 and narrow width.
- [ ] Run npx tsc --noEmit, npm run build -- --mode ubuntu, git diff --check and node --test tests/*.test.mjs.
- [ ] Compare route, action, data, permission, error, empty, deep-link and responsive matrices.

**Commit:** ui: finish accessibility and responsive regression

**Review gate:** Final UI checkpoint. Stop for user review before resuming performance.

---

# Performance tasks

The master spec marks performance as paused. These tasks are ready for a later checkpoint and must not be mixed with UI commits.

## Task PERF-0 — Performance inventory

**Read:** src/App.tsx, projectService.ts, projectServerFacts.ts, surveyPlanningService.ts, surveyService.ts, useDroneMissionReview.ts.

- [ ] Confirm branch, HEAD, WIP, profile, browser and server.
- [ ] Measure cold, F5 and warm for PM/Sup with five samples where possible.
- [ ] Record business-first, Functional Ready, Full Ready, critical/total/duplicate GET, canceled, TTFB, queueing, bytes, errors and timeouts.
- [ ] Separate runtime, simulation and blocked cases.

**Gate:** Repeatable baseline reviewed.

## Task PERF-1 — Scoped read path

**Files:** proven callers only, beginning with src/pages/(sup)/AuditTrail.tsx and src/pages/(sup)/system-control/usePersonnelState.ts. Read projectService.ts, personnelService.ts, personnelScreen.ts and projectReportingService.ts.

- [ ] Replace heavy enrichment with catalog reader only when fields, scope, ordering, pagination and error semantics match.
- [ ] Key query identity by authEpoch, user, role, representation, filters, project/resource/version and cursor where applicable.
- [ ] Preserve refresh, invalidation, 401/403, membership revocation and late-response behavior.
- [ ] Do not change global QueryClient defaults without auditing all callers.
- [ ] Keep only measured improvements and commit each proven caller group separately.

## Task PERF-2A — AI REAL N+1

**Files:** surveyService.ts, DroneMissionAIReview.tsx, useDroneMissionReview.ts, MissionViewport.tsx, DetectionFrame.tsx, related AI read types.

- [ ] Separate detection list and candidate/detail reads.
- [ ] Render the first usable detection without waiting for all 252 candidates.
- [ ] Load selected or visible details with bounded concurrency.
- [ ] Preserve dataset/work/job/attempt/version/detectionId/bbox/frame/GPS/status/filter/statistics and decision guards.
- [ ] Cancel and ignore old scope responses.
- [ ] Keep candidate data out of the post-render background critical path.
- [ ] If list DTO lacks required data, report exact API/field blocker instead of inferring.
- [ ] Test 252 detections, pagination, selected detail, late response, 401/403 and decision guard.

**Commit:** perf: split ai detection list from candidate detail

## Task PERF-2B — Dashboard

- [ ] Separate light project selector from overview and metrics.
- [ ] Render critical overview before independent secondary metrics.
- [ ] Deduplicate identical scope/representation reads.
- [ ] Preserve null, zero, availability, period, filter and source refs.
- [ ] Test PM/Sup scope, project switch, F5, 401/403 and late response.

**Commit:** perf: prioritize dashboard critical data

## Task PERF-2C — Alignment and segments

**Files:** alignment pages and alignmentService.ts, projectPublishedSegments.ts, segmentSetService.ts, geometrySubmissionService.ts.

- [ ] Use Network initiator to identify duplicate GETs.
- [ ] Deduplicate by session, scope, routeVersion, segmentSet, version and filters.
- [ ] Preserve multiple subscribers and cancel only when no subscriber needs the read.
- [ ] Invalidate after save/publish and read the new version/hash.
- [ ] Preserve map geometry, width profile, slab/gap, draft/published state and guards.

**Commit:** perf: deduplicate alignment reads by published scope

## Task PERF-2D — Remaining readers and rpt-09

- [ ] Reproduce PM and Supervisor separately on fixed fixtures.
- [ ] Capture endpoint, method, status, code, correlation and caller for slow/error paths.
- [ ] Fix only proven FE request, mapping, abort or cache identity bugs.
- [ ] Report correct FE requests with server failures without changing proxy or Backend.

## Task PERF-3 — Upload and resume

**Files:** handoverUploadService.ts, coverageDocumentService.ts, uploadPartUrl.ts and direct upload callers.

- [ ] Verify batch partNumbers, idempotency, renewal, partSizeBytes, complete and VERIFIED contract.
- [ ] Benchmark concurrency 1, 2, 3, 4 and 6 only within contract limits.
- [ ] Preserve uploadId, journal, SHA-256, partNumber, ETag, If-Match and byte identity.
- [ ] Test out-of-order parts, network loss, expired URL, lost response, account switch and same-file resume.
- [ ] Do not re-upload confirmed parts unless contract requires it.
- [ ] Measure slice cost, hash CPU and heap. Add Web Worker only with measured benefit.

**Commit:** perf: parallelize verified multipart uploads

## Task PERF-4 — Download, media and streaming

**Files:** projectExportService.ts, sourceVideoService.ts, storage/media callers and direct viewers.

- [ ] Measure first byte, first frame, seek, total bytes, object URL lifetime and peak heap.
- [ ] Use Range only when response supports 206. Report 200 or unsupported Range accurately.
- [ ] Abort on source changes, release object URLs and keep permission/snapshot/source.
- [ ] Keep full checksum verification and distinguish preview from verified download.
- [ ] Test signed URL expiry, 401/403, storage errors and late responses.

## Task PERF-5 — Mutation and reconciliation

**Files:** direct command services including surveyActions.ts, acceptanceService.ts, fieldCreateCommands.ts, repairWorkflowService.ts, notificationService.ts and notificationSupervisorService.ts.

- [ ] Measure preflight, mutation, receipt, mandatory GET and render separately.
- [ ] Preserve CSRF, role, scope, If-Match, Idempotency-Key, journal and receipt.
- [ ] Invalidate only proven affected reads and retain mandatory reconciliation.
- [ ] Test lost response, 409, 429, GET failure after receipt, double click, cross-role and Mobile-originated updates.
- [ ] Never replay an unknown mutation with a new identity or show success before reconciliation.

## Task PERF-6 — Rendering and memory

- [ ] Profile Zustand selectors, list computation, MapLibre layers, video/bbox progress, timers, listeners, GeoJSON parsing and object URLs.
- [ ] Apply memoization or virtualization only with measured benefit and preserved keyboard, selection, pagination and visual behavior.
- [ ] Preserve geometry, bbox, coordinates and formulas.
- [ ] Measure render commits, long tasks and heap through repeated navigation and media changes.

## Task PERF-7 — Scoped prefetch

- [ ] Start only after P0 data is ready and scope/auth is valid.
- [ ] Try one or two lightweight list candidates with cancellation.
- [ ] Do not prefetch media, geometry, all candidates or mutations.
- [ ] Keep only if Functional Ready improves without main-request, error or heap regression.

## Task PERF-8 — Full benchmark and checkpoint

- [ ] Re-measure all PM/Sup routes with the same production build, browser, server, account, data and network.
- [ ] Report medians, ranges, samples, timeouts, errors, TTFB, queueing, bytes, business-first, Functional Ready, Full Ready, critical/total/duplicate GET, render and heap.
- [ ] Run full regression here. Earlier tasks run focused smoke checks.
- [ ] Separate measured, simulated and blocked results.
- [ ] Push performance commits to perf/pm-sup-loading. Do not merge to hoang without acceptance.

---

## Definition of done

- [ ] All route, tab, modal, action, permission and data-source rows have a before/after record.
- [ ] UI changes are presentation-only and preserve all business behavior.
- [ ] Performance changes have a measured bottleneck and do not duplicate cd1ad0a or b549799.
- [ ] Calendar preserves PLAN/TASK/occurrence, filters, actions, deep links and roles.
- [ ] AI preserves list/detail identity, bbox, frame, GPS, decision and missing-source behavior.
- [ ] Upload preserves bytes, checksum, ETag, idempotency, journal, complete and VERIFIED.
- [ ] Mutation preserves guard, payload, receipt, reconciliation and retry identity.
- [ ] Cache identity includes session, actor, role, scope, representation, version, filter and cursor where required.
- [ ] Typecheck, build, diff check, focused tests and final regression pass, with blockers listed.
- [ ] Each accepted group has its own rollbackable commit.
- [ ] No source code is changed while the plan is under review.

## Review questions

1. Does each task keep the exact source and contract boundaries from the attached spec?
2. Should any UI task be split further before implementation?
3. Should UI-0 inventory or the calendar task run first after review?
4. Which performance checkpoint should be explicitly resumed after UI review?

This plan is ready for review. Implementation starts only after the task breakdown is accepted.


## Review corrections incorporated

The following traceability and subtask rules are mandatory additions to the plan. They refine task boundaries and do not add product functionality.

### Master Spec traceability

| Plan group | Mandatory Master Spec sections |
| --- | --- |
| UI-0 | A1-A3, D1, D3, E1 UI-0, E2, G |
| UI-1A | B1-B3, B6, E1 UI-1 |
| UI-1B | B4-B6, E1 UI-1, E2 |
| UI-2A | C1-C4, C6, D2.5, E1 UI-2 |
| UI-2B | C4-C6, D2.5, E1 UI-2 |
| UI-2C | C5-C6, D2.5, E1 UI-2 |
| UI-3A | D1.1, D2.2, E1 UI-3 |
| UI-3B | D1.1, D2.3, E1 UI-3 |
| UI-3C | D1.1, D2.4, E1 UI-3 |
| UI-4A | D2.6, E1 UI-4 |
| UI-4B | D2.6-D2.7, E1 UI-4 |
| UI-4C | D2.8, E1 UI-4 |
| UI-4D | D2.8, E1 UI-4 |
| UI-5A | D2.9, D2.10, E1 UI-5 |
| UI-5B | D2.7, D2.9, E1 UI-5 |
| UI-5C | D2.10, E1 UI-5 |
| UI-6A | D2.1, E1 UI-6 |
| UI-6B | D2.11, E1 UI-6 |
| UI-6C | D2.12, E1 UI-6 |
| UI-6D | D2.12, E1 UI-6 |
| UI-6E | D2.13, E1 UI-6 |
| UI-6F | D2.13, E1 UI-6 |
| UI-7 | B5-B6, E1 UI-7, E2 |
| PERF-0 | A3, F1, F6, G |
| PERF-1A | F1, F6 and Appendix 1 Phase 1 |
| PERF-1B | F1, F6 and Appendix 1 Phase 1 |
| PERF-2A | F1 and Appendix 1 Phase 2A |
| PERF-2B | F1 and Appendix 2 section 5.2 |
| PERF-2C | F1 and Appendix 2 section 5.3 |
| PERF-2D | D3, F1 and Appendix 2 section 5.4 |
| PERF-3A/B/C | F2 |
| PERF-4 | F3 |
| PERF-5 | F4 |
| PERF-6/7 | F5 |
| PERF-8 | F6, E2 |

Every subtask keeps the following explicit boundaries. It changes only the presentation files or measured performance callers listed for that subtask. It does not change business services, DTO mapping, mutation, validation, role guards, payload, ETag/version, idempotency, journal, receipt or reconciliation merely to match the design. A pre-existing business defect is reported separately. The JSX exception is limited to the approved UI tasks. AGENTS.md is not edited, and this exception is not applied to performance tasks.

### UI-0 corrected baseline

- Baseline Drone is the currently running Drone survey screen and existing list behavior. It is not an unimplemented calendar.
- The route inventory must include route, alias, menu, tab, subview, modal, form, handler, field, validation, data source, role, status, payload, deep link and test case.
- Record current HEAD, upstream, dirty files, WIP and the paused Codex performance session.
- Propose ui/warm-minimalism from the user-approved baseline but do not create a branch or worktree before approval.
- Do not overwrite or delete artifacts.

### UI-1A — Design tokens and typography

**Master Spec:** B1-B3, B6, E1 UI-1.

**Files to read:** index.html, src/design-tokens.ts, tailwind.config.js, src/index.css, all hard-coded color/font/spacing classes found by audit.

**Files to modify after audit:** only design-token and CSS presentation files, plus classes directly required to consume those tokens.

**Do not modify:** route, API, service, mapper, handler, role guard, validation or business status.

**Tests and acceptance:**

- [ ] Audit all B1-B6 color, semantic status, typography, spacing, radius, sidebar, table, modal, drawer and focus rules.
- [ ] Keep map, legend and severity colors semantically correct rather than globally recoloring them.
- [ ] Use Roboto and the specified scale, text-first layout, no gradient, glass, glow, nested decorative cards or AI slop.
- [ ] Use CSS transitions as default. Any GSAP candidate requires version, license, bundle impact, cleanup, reduced-motion and a measured benefit.
- [ ] Check contrast, focus-visible, keyboard, overflow and screenshot parity.
- [ ] Commit ui: apply design tokens and typography. Roll back this commit independently.

### UI-1B — App shell and shared components

**Master Spec:** B4-B6, E1 UI-1, E2.

**Files:** PMLayout.tsx, SupLayout.tsx, Sidebar.tsx, Header.tsx, PanelKit.tsx, Button.tsx, ToastContainer.tsx and direct shared callers.

**Tests and acceptance:**

- [ ] Preserve branding, menu order, route aliases, header actions, notifications, account menu, logout and force-password routing.
- [ ] Check shared component callers before changing a shared class.
- [ ] Check responsive layout, focus return, modal behavior, toast behavior and reduced motion.
- [ ] Commit ui: apply app shell presentation. Roll back independently.

### UI-2A — Calendar views

**Master Spec:** C1-C4, C6, D2.5, E1 UI-2.

**Files:** SurveyRequests.tsx, SurveyOccurrenceSchedule.tsx, SurveyHeader.tsx, SurveyKpiCards.tsx, SurveyTable.tsx and calendar presentation helpers.

**Tests and acceptance:**

- [ ] Implement day, week, month and list presentation from the current source. Week is Monday through Sunday and displays Asia/Ho_Chi_Minh.
- [ ] Keep mini calendar, toolbar, KPI, filters, search, list and records without time.
- [ ] Keep ALL/PENDING/SCHEDULED/COMPLETED semantics, project filter semantics, grouping, pagination and role visibility.
- [ ] Do not invent occurrence, task, assignment, status, flight time, progress or conflict from overlapping events.
- [ ] Check month/year boundaries, multi-day records, missing timestamps, response races and screenshots.
- [ ] Commit ui: add survey calendar views. Roll back independently.

### UI-2B — Survey detail and occurrence

**Master Spec:** C4-C6, D2.5, E1 UI-2.

**Files:** SurveyRecordDetailModal.tsx, SurveyRecordActions.tsx, occurrence/detail components and direct presentation callers.

**Tests and acceptance:**

- [ ] Audit the real occurrence source before rendering recurring records. Do not create N+1 reads while opening the calendar.
- [ ] Keep PLAN distinct from TASK, occurrence parent/child, materialized task links, assignment, status, version and action guards.
- [ ] Keep highlightCode, surveyRecordId, surveyRecordKind, F5, back/forward, close, retry, dataset, video, AI and simulator behavior.
- [ ] Never use plan ETag in place of occurrence version. Never auto-assign later occurrences.
- [ ] Commit ui: preserve survey detail and occurrence actions. Roll back independently.

### UI-2C — CreateSurvey and form/modal

**Master Spec:** C5-C6, D2.5, E1 UI-2.

**Files:** src/pages/(pm)/CreateSurvey.tsx, src/pages/(pm)/create-survey/CreateSurveyForm.tsx, CreateSurveyHeader.tsx, FlightCorridorMap.tsx, OverlapHelpBox.tsx, types.ts, surveyBandDisplay.ts and direct form/modal callers.

**Tests and acceptance:**

- [ ] Preserve controls, required fields, recurrence, route/set scope, dates, assignment, validation, payload, CSRF, idempotency, version and handlers.
- [ ] Keep dataset, submission, video, AI navigation and simulator actions that current guards permit.
- [ ] Check deadline semantics, dueAt separation, warranty/scope guards, loading/error/empty and mobile-width form scrolling.
- [ ] Commit ui: organize survey creation form. Roll back independently.

### UI-3A — PM and Supervisor dashboards

**Master Spec:** D1.1, D2.2, E1 UI-3.

**Files:** PMDashboard.tsx, SupDashboard.tsx, dashboard widgets and direct presentation callers.

**Acceptance:** real KPI fields and units, null/zero/availability/period preserved, no invented trend or forecast, role-specific source, scope switch and loading/error/empty checks. Commit ui: organize dashboard presentation.

### UI-3B — Projects, project detail and membership

**Master Spec:** D1.1, D2.3, E1 UI-3.

**Files:** ProjectList.tsx, ProjectOverview.tsx, project detail/form components and direct presentation callers.

**Acceptance:** names/codes, project selector, staff/membership, warranty dates, project forms, API errors, permissions and deep links preserved. No service or mapping change for visual work. Commit ui: organize project views.

### UI-3C — Routes and segments

**Master Spec:** D1.1, D2.4, E1 UI-3.

**Files:** AlignmentSegments.tsx and direct files under src/pages/(pm)/alignment.

**Acceptance:** map, geometry, draft/published status, segment set, version/hash, width/slab/gap forms, save/publish and retry guards preserved. Commit ui: organize route and segment views.

### UI-4A — AI REAL and review

**Master Spec:** D2.6, E1 UI-4.

**Files:** DroneMissionAIReview.tsx, drone-review components, AIReviewInbox.tsx, AI review components and direct presentation callers.

**Acceptance:** dataset/work/job/attempt, detection/candidate/frame, bbox, telemetry meaning, GPS, source, status, decision, video and missing-source states preserved. Commit ui: organize AI review.

### UI-4B — Intake, reports and defects

**Master Spec:** D2.6-D2.7, E1 UI-4.

**Files:** AIReviewInbox.tsx, ai-review case/report components, DefectDetailVerify.tsx and defect-verify components.

**Acceptance:** report/evidence scope, possible matches, source/task links, defect, GPS/manual path, pagination, actor and decision guards preserved. Commit ui: organize intake and defect views.

### UI-4C — FIELD

**Master Spec:** D2.8, E1 UI-4.

**Files:** FieldTasks.tsx, field-task presentation components and direct callers.

**Acceptance:** source-task, effective submission, image GPS, currentRepair, review/final/supplement, task code, status, project scope, assignment and guard preserved. Commit ui: organize FIELD views.

### UI-4D — Offline

**Master Spec:** D2.8, E1 UI-4.

**Files:** OfflineCoordination.tsx and offline presentation components.

**Acceptance:** devices/grants/packages/snapshots, project scope, journal, revoke guards, receipt, retry and permission states preserved. Commit ui: organize offline coordination.

### UI-5A — Normal and repair packages

**Master Spec:** D2.9, D2.10, E1 UI-5.

**Files:** RepairProposals.tsx, proposal components and direct read callers.

**Acceptance:** package/defect/item/task codes and names, eligibility, policy/checklist, scope, quantity, materials, deadlines, missing source and status preserved. Commit ui: organize Normal and repair packages.

### UI-5B — FastTrack and assignment

**Master Spec:** D2.7, D2.9, E1 UI-5.

**Files:** FastTrackDispatch.tsx, fast-track components, AssignCrew.tsx and direct presentation callers.

**Acceptance:** preflight, policy, active/completed conflict, 409, assignment, rejected/reassign, receipt, journal and role guards preserved. Commit ui: organize FastTrack and assignment.

### UI-5C — Proposal approval and acceptance

**Master Spec:** D2.10, E1 UI-5.

**Files:** ProposalApprovalDetail.tsx, AcceptanceList.tsx, EvidenceCloseoutDetail.tsx, acceptance components.

**Acceptance:** Supervisor approval/rejection, evidence grouping, currentRepair, review history, measurements, sign-off and completion guards preserved. Commit ui: organize approval and acceptance.

### UI-6A — Auth and profile

**Master Spec:** D2.1, E1 UI-6.

**Files:** auth page components and ProfilePage.tsx.

**Acceptance:** WebSession, CSRF, force password, renew, logout, redirects, validation and account switch preserved. Commit ui: organize auth and profile.

### UI-6B — Personnel and permissions

**Master Spec:** D2.11, E1 UI-6.

**Files:** PersonnelManagement.tsx, system-control components and personnel presentation callers.

**Acceptance:** account names, emails, roles, memberships, status, supervisor-only controls, table overflow, modal scroll and action guards preserved. Commit ui: organize personnel and permissions.

### UI-6C — Notifications

**Master Spec:** D2.12, E1 UI-6.

**Files:** notification hubs, notification panels and direct notification callers.

**Acceptance:** recipient scope, unread count, pagination/cursor, mark-read, ACK, assignment, metadata and source links preserved. Opening does not ACK. Commit ui: organize notifications.

### UI-6D — Audit and retention

**Master Spec:** D2.12, E1 UI-6.

**Files:** AuditTrail.tsx, retention/system-control components and direct callers.

**Acceptance:** timeline actor, PARTIAL/reasonCodes, cursor, project scope, warranty date, hold/delete guard and status preserved. Commit ui: organize audit and retention.

### UI-6E — Reports and Risk Analytics

**Master Spec:** D2.13, E1 UI-6.

**Files:** RiskAnalytics.tsx, risk-analytics components, ReportingMenu and report presentation callers.

**Acceptance:** metric source, units, null/zero, baseline coverage, segment table/map, filters, history, reconciliation and export preserved. Commit ui: organize reports and risk analytics.

### UI-6F — Research, labeling and training export

**Master Spec:** D2.13, E1 UI-6.

**Files:** ResearchValidation.tsx, research components, training label components and export presentation callers.

**Acceptance:** annotation coordinates, image bounds, draft state, approved-label source, export scope, permission and mutation guards preserved. Commit ui: organize research and labeling.

### UI-7 — Animation, accessibility and full UI regression

**Master Spec:** B5-B6, E1 UI-7, E2.

- [ ] Apply the exact B6 duration and reduced-motion rules.
- [ ] Prohibit full-page animation, bulk row staggering, fetch delay, submit delay and navigation delay.
- [ ] Run focused regression after every UI subtask. UI-7 runs the cross-route sweep and does not defer all testing to the end.
- [ ] Measure Functional Ready, critical GET, bundle, CLS, long tasks and peak heap before/after.
- [ ] Check upload, streaming, map, video, bbox and write forms affected by theme.
- [ ] Commit ui: finish accessibility and responsive regression only after every subtask has its focused evidence.

### Performance subtask corrections

#### PERF-1A — Personnel and legacy audit

**Master Spec:** F1, F6, Appendix 1 Phase 1.

- [ ] Recheck cd1ad0a and b549799 with existing benchmark and regression evidence. Do not repeat accepted work.
- [ ] Check heavy project enrichment versus catalog representation, scope, ordering, paging and error semantics.
- [ ] Check Supervisor replacing primary PM, membership revocation, revalidation 401/403, Mobile-originated change, cross-role update and late old-scope response.
- [ ] Preserve P0/P1/P2/P3 separation, scoped TanStack Query and per-source freshness.
- [ ] Commit each proven caller group separately and rollback on regression.

#### PERF-1B — FIELD and Offline

**Master Spec:** F1, F6, Appendix 1 Phase 1.

- [ ] Measure FieldTasks and OfflineCoordination readers independently.
- [ ] Share cache only for equivalent lightweight representations and only with a measured benefit.
- [ ] Check project/role changes, membership revocation, eligibility loss, 401/403 revalidation and late responses.
- [ ] Keep permission, preflight, ETag and mandatory readback outside cache decisions.
- [ ] Commit only a proven group.

#### PERF-2A — AI REAL list/detail

**Master Spec:** F1, Appendix 1 Phase 2A.

- [ ] Do not wait for all candidates before opening the first detection.
- [ ] Do not load all candidates in a background sweep after render.
- [ ] Keep deep link, pagination, REAL mode, dataset, work, job, attempt, frame, bbox, GPS, telemetry, status, filters and statistics.
- [ ] A candidate not yet read is not Chờ duyệt.
- [ ] Use the old 259-GET model and a conditional 3–6 GET initial path goal as evidence targets, not as an acceptance claim.
- [ ] Report exact list-DTO blockers instead of inferring fields.

#### PERF-2B — Dashboard

**Master Spec:** F1, Appendix 2 section 5.2.

- [ ] Keep all F1 cache identity, P0/P1/P2/P3, scope, freshness, invalidation and 401/403 rules.
- [ ] Separate lightweight selector, critical overview and secondary metrics.
- [ ] Test project/role/cross-role updates and eligibility changes.

#### PERF-2C — Alignment

**Master Spec:** F1, Appendix 2 section 5.3.

- [ ] Preserve routeVersion, segmentSet, geometry hash, version, draft/published state, cancellation and revalidation after publication.
- [ ] Deduplicate only identical requests with identical source representation and filters.
- [ ] Check both PM and Supervisor where the caller is shared.

#### PERF-2D — Full route readers

**Master Spec:** D3, F1, Appendix 2 section 5.4.

- [ ] Audit every PM/Sup route in the inventory, not only rpt-09 or one observed API error.
- [ ] Apply lightweight list, server pagination, on-demand detail, bounded parallel fetching and scoped cache only with direct evidence.
- [ ] Capture endpoint, method, status, code, correlation and caller for slow/error paths.
- [ ] Keep correct FE requests unchanged when the server is the blocker.

#### PERF-3A — Upload benchmark and contract verification

**Master Spec:** F2.

- [ ] Read handoverUploadService.ts, coverageDocumentService.ts, uploadPartUrl.ts and contract before changing upload behavior.
- [ ] Verify batch partNumbers, idempotency, renewal, partSizeBytes, complete, VERIFIED, file metadata, road-coverage and mandatory readback.
- [ ] Benchmark concurrency 1, 2, 3, 4 and 6 only within provider limits.
- [ ] Measure hash, session creation, URL issuance, PUT, complete, VERIFIED and total business completion.
- [ ] Do not log presigned URLs, cookies, tokens or send Web credentials to storage.
- [ ] Do not create a new session to bypass an error.

#### PERF-3B — Parallel multipart, journal and resume

**Master Spec:** F2.

- [ ] Preserve bytes, SHA-256, uploadId, partNumber, ETag, journal, If-Match and idempotency.
- [ ] Handle out-of-order completed parts, lost network, expired URL, lost response, account switch and resume of the same file.
- [ ] Do not re-upload confirmed parts unless the contract requires it.
- [ ] Never complete concurrently more than the contract allows and keep complete idempotent.
- [ ] Commit only after the benchmark and focused regression pass.

#### PERF-3C — Hash, memory and full upload regression

**Master Spec:** F2.

- [ ] Measure file.slice cost, hash CPU, heap and total memory.
- [ ] Add Web Worker only if benchmark proves benefit without changing bytes or ordering.
- [ ] Test PDF, image, video, ZIP, small file, multi-part file, retry, URL expiry, 401/403 and VERIFIED.
- [ ] Keep upload content uncompressed and unencoded.

### Execution control required for every subtask

Every UI and performance subtask must include the following in its execution record:

1. The exact Master Spec section.
2. Files read.
3. Files planned for modification or creation after source audit.
4. Files and behaviors explicitly outside scope.
5. Focused test cases and expected results.
6. Acceptance criteria.
7. A separate rollbackable commit.
8. Handoff evidence including SHA, diff, checks, runtime versus simulation and blockers.

If a regression appears, stop that subtask, revert only its commit and rerun its focused checks. Do not change a business service in a UI subtask without a separately approved requirement. Do not resume performance or create the UI branch/worktree until the corresponding checkpoint is approved.

### Traceability conclusion

The implementation plan now maps A1-G, C1-C6, D1-D3, E1-E2 and F1-F6 to explicit tasks. The historical appendices remain context and evidence. They are not executable prompts. No source code is changed by this plan update.

