# RoadGuard Web PM/Supervisor — V2 delivery audit

Date: 2026-12-01
Branch: `feature/roadguard-ui-performance`
Latest source checkpoint: `5149a59`
Backend/runtime used for the latest browser checks: Ubuntu production preview with the configured WebSession and existing server proxy. No production mutation was sent.

## Status

| Group | Status | Evidence |
| --- | --- | --- |
| R00 | IMPLEMENTED_UNVERIFIED | Existing reports, source review, build and focused regression |
| R01 | IMPLEMENTED_UNVERIFIED | Warm Minimalism shell commits including Supervisor navigation, runtime screenshots and benchmarks pending |
| R02 | IMPLEMENTED_UNVERIFIED_RUNTIME_PARTIAL | `49569e4`, `b2d64c0`, authenticated PM/Supervisor calendar checks, focused calendar tests |
| R03 | IMPLEMENTED_UNVERIFIED | Dashboard catalog GET 3 → 2 in five paired PM observations. KPI timings remain inconclusive |
| R04 | IMPLEMENTED_UNVERIFIED | Runtime screenshots and same-UI comparison on one project at 5 + 5 samples per role. Upload, download and membership scenarios remain open |
| R05 | IMPLEMENTED_UNVERIFIED | Map/canvas sizing and a reduction of roughly five GETs confirmed on Đường số 2, with screenshot evidence from both roles. Save and publish remain open |
| R06 | IMPLEMENTED_UNVERIFIED | Runtime evidence for the missing list projection. On-demand detail and media verification pending |
| R07 | IMPLEMENTED_UNVERIFIED | PM runtime screenshot and five samples per build. Supervisor route and workflow evidence pending |
| R08 | IMPLEMENTED_UNVERIFIED | PM field task runtime and 5 + 5 layout samples. Crew request deferral was rolled back after the form became slower |
| R09 | IMPLEMENTED_UNVERIFIED | PM list and selected detail screenshot, with rapid-selection samples. Supervisor and write workflows remain open |
| R10 | IMPLEMENTED_UNVERIFIED | PM modal screenshot and 5 + 5 same-layout package benchmarks. Supervisor and command paths pending |
| R11 | IMPLEMENTED_UNVERIFIED | Assign Crew screenshot and 5 + 5 samples for the empty result. FastTrack and assignable-item tests remain open |
| R12 | IMPLEMENTED_UNVERIFIED | PM detail opened with comparison and criteria. List benchmark reached the target in 5/5 baseline and 4/5 after. Supervisor and mutation cases remain open |
| R13 | IMPLEMENTED_UNVERIFIED | PM profile screenshot and five successful samples per build. Supervisor and account lifecycle cases remain open |
| R14 | IMPLEMENTED_UNVERIFIED | Supervisor personnel detail screenshots and 5 + 5 list samples. Cross-role changes and account commands pending |
| R15 | IMPLEMENTED_UNVERIFIED | PM workspace screenshot and 5 + 5 samples, catalog GET 2 → 1. Supervisor and full action matrix pending |
| R16 | IMPLEMENTED_UNVERIFIED | Retention detail checked with both roles and five list samples per role and build. Timeline and write cases remain open |
| R17 | IMPLEMENTED_UNVERIFIED | Segment/report runtime samples and screenshots still incomplete for export and alias routes |
| R18 | IMPLEMENTED_UNVERIFIED | Research workspace samples, no approved manifest/ZIP fixture |
| R19 | IMPLEMENTED_UNVERIFIED | `7f5f1c2`, dashboard catalog GET reduction, 3+3 authenticated samples |
| R20 | IMPLEMENTED_UNVERIFIED | 28/28 authenticated route smoke, full source tests and production build |

No group is marked PASS solely from typecheck or HTTP 200. The remaining statuses require runtime fixtures or measurements described below.

## Code and performance changes in this continuation

- Survey calendar now uses raw Backend planned start/end facts, Asia/Ho_Chi_Minh wall-clock conversion, exact month boundaries, cross-midnight slices, overlap lanes, a mini calendar and a list fallback for records without a complete window.
- Survey detail navigation clears scoped state before URL changes and loads the selected record from one effect. The prior click-plus-deep-link duplicate read was removed.
- Dashboard survey readers reuse the project scope already fetched by `dashboardService`. The direct dashboard path reduced observed `/projects` reads from 3 to 2 in three samples.
- API paths, write payloads, guards, roles, CSRF, idempotency, versions and journal behavior were not changed.

## Verification

- `tsc --noEmit --pretty false`: passed.
- Ubuntu Vite production build: passed.
- `git diff --check`: passed.
- Full Node regression: 37 tests passed.
- Calendar-focused tests: timezone, month/year boundary, cross-midnight and overlap lanes passed.
- Authenticated browser route smoke: 14 PM routes plus 14 Supervisor routes visited on the new production preview. No route redirected to login and no role-page alert appeared.
- Calendar runtime: 5/5 ready loads for each role. PM used 9 GETs and Supervisor 15 GETs with no HTTP errors in the measured samples.
- R19 dashboard samples: three old-preview samples observed 3 project catalog GETs, three new-preview samples observed 2. The result is a direct catalog reduction, not a claim that all dashboard reads are deduplicated.

## Remaining blockers and unverified work

- No approved fixture was available for occurrence write, export/ZIP, storage, AI label mutation, repair mutation, acceptance mutation or assignment mutation. These remain unverified.
- Full cold/F5/warm benchmark, TTFB, queueing, CLS, long-task, render-commit and heap measurements were not collected for every PM/Supervisor route.
- R17 export and alias-route screenshot coverage is incomplete.
- R18 manifest/content/ZIP and approved-label fixture coverage is incomplete.
- Existing reports contain historical runtime/Backend limitations. They remain evidence with their original scope and are not upgraded by this audit.

## Artifacts

- Runtime calendar screenshot is retained outside Git at `artifacts/roadguard-v2-r02-sup-week.jpg`.
- Prior R17/R18 sample CSVs remain in `reports/ROADGUARD-R17-SAMPLES.csv` and `reports/ROADGUARD-R18-SAMPLES.csv`.

This report does not claim the entire business workflow is fully accepted. The remaining work is runtime acceptance and measurement, plus any FE correction found by those checks.
