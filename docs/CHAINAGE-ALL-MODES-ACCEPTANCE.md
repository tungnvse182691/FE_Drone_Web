# Chainage all modes — FE acceptance

Date: 2026-12-10 (Asia/Saigon). Source baseline: 7e822b61ff8926bfe41a9d94e4aa73d6443c03fc. Branch main, repository khoa025ne/FE_Drone_Web.

## Implemented scope

- MEASURE_ONLY: existing MapLibre picker supports one point. Selecting only changes the local picker; explicit confirmation fills station/offset. Segment sequence is included only for a pinned matching set. Creation revalidates geometry, calibrated station/offset and segment. Missing reliable location permits plain field instructions.
- Normal: new assignments read the exact obligation's official coverage scope, verify the location-frame hash against task pins, serialize the assigned scope separately into task.instructions. reason remains the user's text and measurementScope remains a JSON object.
- Fast Track: the same scope-copy convention is applied per item, including multi-item dispatch. No scope from the first item is reused for the batch. Source item, Defect, obligation, state, ETag and existing policy/checklist guards remain checked.
- Reads/review: shared strict parser separates human instructions from the machine block, retaining original text for legacy/malformed/mismatched input. Measurement differences use observed offset, never station. Source panel prioritizes confirmed actual observations and converts only on matching route/version/CRS geometry.
- Repair review: the selected submission, task, item, Defect, project, attempt, assignment and current binding ID must match before showing the official scope with that observation. Historical or incomplete linkage shows insufficient evidence rather than another attempt's position. Preconstruction assessment is labelled separately from repair claim.
- No automatic approval/rejection, readiness/START/FINISH guard or business mutation was added. No Backend/Mobile/API schema change.

## Scope/frame limitation (explicit safe fallback)

The current RoadCoverage scopes expose obligationId, roadSectionId, locationVersion, from/to and lateral offsetFrom/offsetTo, but no longitudinal STATION/OFFSET discriminator. A matching h4-frame-v1 hash proves the pins, not the longitudinal numeric interpretation. New repair instructions therefore preserve the official numeric scope with frame UNKNOWN and both longitudinal offsets '-'. No invented conversion, lateral-as-longitudinal substitution or outside-distance claim is made. If coverage is missing, ambiguous, unreadable or malformed, use plain instructions plus the UI explanation. A mismatched frame hash retains the source-mismatch error.

The shared codec/comparison supports verified STATION/OFFSET fixtures. The present API reader deliberately does not guess those frames from repairPlan, draft or field names. Repair outside-distance is unavailable for UNKNOWN scope.

## Journal, receipt and existing flows

- New commands serialize once before journaling. Pending commands preserve exact body/key/snapshot/hash semantics; no regeneration on replay.
- New headers are checked during task readback. Mismatch keeps the receipt; subsequent reconciliation reads without a duplicate POST.
- Existing reassignment, supplement, received-transfer, Offline, Late Claim and Field Discovery command paths are unchanged. Tasks created outside these supported new-dispatch paths are not retrofitted. Their legacy/plain instructions remain readable.
- Tests exercise existing journal behavior plus lost responses/readback, per-item Fast Track replay and measurement held geometry snapshots. This is fixture verification, not physical-device Offline E2E.

## Automated evidence

| Gate | Result |
| --- | --- |
| Targeted codec/geometry/official scope/binding/three command flows | 35/35 PASS |
| Canonical node --test --test-reporter=tap tests/*.test.mjs | 559/559 PASS, 0 fail, 0 skip, no force-exit |
| TypeScript | PASS via npm run build (tsc -b) |
| Production Vite build | PASS; existing large-chunk advisory remains |
| System Lab | LAB_CHUNKS=0 with VITE_ENABLE_SYSTEM_LAB unset |
| git diff --check | PASS |

Canonical log: chainage-regression-final.log; build log: chainage-build-final.log, in the chat's external visualization directory. Targeted suite includes nonlinear calibration, missing/invalid calibration, origin=1, offset boundary comparisons, LF/CRLF, malformed headers, numeric precision/no exponent, 1000-character limit, frame/pin mismatch and exact binding/submission isolation.

## Live read-only browser evidence

Authenticated PM, https://localhost:3000, served from this C: worktree; no business create/submit/review request was sent.

- PRJ-KENHDONG / Kênh Đông Report, defect DEF-BEFDBB59: create-measurement form and one-point MapLibre picker opened against actual backend data.
- Geometry GET 200: routeVersionId da027d31-cd0b-4aec-9bf6-f6751f7d7d68, engineeringSrid 32648, lengthMeters 1270.2123655391706, 296 metric points, stationOriginMeters 1. chainageCalibration omitted (not asserted to be an explicit null). Seven published segments shown.
- A real route coordinate 106.5030046,10.9461954 was selected through the map's click event: local preview station 90.58300337957802 / offset 89.58300337957802. Explicit confirm populated the form; no task was created.
- Drone and image GPS are labelled as references; no GPS is promoted to an exact Defect location. Existing Crew observation was shown separately.
- Dark desktop map and Light narrow map visually observed with actual map tiles. Browser requested 390x844 but enforced an actual CSS viewport 502x732; this is NOT a verified 390px result or full responsive matrix. Dialog scroll works; confirm remains below media in the scrollable body.
- Images saved outside source: chainage-live-measure.jpg (Dark map), chainage-live-narrow-light.jpg (Light narrow map). No fixture image or script is added to production.
- No claim of live mutation, Mobile E2E or Supervisor acceptance is made. Normal/Fast Track command behavior is fixture-verified; additional live eligible dispatch/acceptance cases require appropriate fixtures and are not fabricated.

## UI/UX Information Simplification & Data Quality

Reused existing RoadGuard AppDialog, arc Button, forms, source panel and MapLibre design. One-point measuring hides two-point controls and does not add lateral input. Repair dispatch shows existing official scope rather than duplicate editable scope fields. Parsed machine blocks are not rendered again as human instructions; malformed/legacy text is retained. Existing source/provenance warnings and business identifiers are preserved. No fake geometry, coordinates, scope or user data was introduced. This change does not claim a complete UI audit.

## Generated instructions payloads for Mobile

These are exact outputs of the production serializeTaskLocation function using explicitly labelled shared test fixtures, not persisted live commands. UUIDs are the specification's fixture IDs. There were no authorized live business mutations, so these must not be called live persisted task payloads. The instructions string is the same wire field in create/assign task; JSON escape sequences below encode actual newlines. Normal and Fast Track currently use UNKNOWN for the contract limitation above.

### MEASURE_ONLY

Length: 171/1000.

```json
{
  "instructions": "[Vị trí PM đề xuất v1]\nLý trình (m): 201\nKhoảng cách từ đầu tuyến (m): 200\nPhân đoạn tham khảo: 1\n---\nKiểm tra vết nứt tại khu vực đã chọn, đối chiếu thực tế trước khi đo."
}
```

Decoded value:

```text
[Vị trí PM đề xuất v1]
Lý trình (m): 201
Khoảng cách từ đầu tuyến (m): 200
Phân đoạn tham khảo: 1
---
Kiểm tra vết nứt tại khu vực đã chọn, đối chiếu thực tế trước khi đo.
```

### Normal

Length: 454/1000.

```json
{
  "instructions": "[Phạm vi sửa chữa PM giao v1]\nHạng mục: 11111111-1111-4111-8111-111111111111\nPhiên bản tuyến: 22222222-2222-4222-8222-222222222222\nBộ phân đoạn: 33333333-3333-4333-8333-333333333333\nHệ tham chiếu dọc: UNKNOWN\nPhạm vi dọc từ (m): 201\nPhạm vi dọc đến (m): 221\nKhoảng cách dọc từ đầu tuyến từ (m): -\nKhoảng cách dọc từ đầu tuyến đến (m): -\nĐộ lệch ngang từ (m): 2\nĐộ lệch ngang đến (m): 3\n---\nĐối chiếu vị trí trước khi thực hiện phương án sửa chữa đã giao."
}
```

Decoded value:

```text
[Phạm vi sửa chữa PM giao v1]
Hạng mục: 11111111-1111-4111-8111-111111111111
Phiên bản tuyến: 22222222-2222-4222-8222-222222222222
Bộ phân đoạn: 33333333-3333-4333-8333-333333333333
Hệ tham chiếu dọc: UNKNOWN
Phạm vi dọc từ (m): 201
Phạm vi dọc đến (m): 221
Khoảng cách dọc từ đầu tuyến từ (m): -
Khoảng cách dọc từ đầu tuyến đến (m): -
Độ lệch ngang từ (m): 2
Độ lệch ngang đến (m): 3
---
Đối chiếu vị trí trước khi thực hiện phương án sửa chữa đã giao.
```

### FastTrack

Length: 456/1000.

```json
{
  "instructions": "[Phạm vi sửa chữa PM giao v1]\nHạng mục: 44444444-4444-4444-8444-444444444444\nPhiên bản tuyến: 22222222-2222-4222-8222-222222222222\nBộ phân đoạn: 33333333-3333-4333-8333-333333333333\nHệ tham chiếu dọc: UNKNOWN\nPhạm vi dọc từ (m): 401\nPhạm vi dọc đến (m): 421\nKhoảng cách dọc từ đầu tuyến từ (m): -\nKhoảng cách dọc từ đầu tuyến đến (m): -\nĐộ lệch ngang từ (m): 2\nĐộ lệch ngang đến (m): 3\n---\nĐánh giá hiện trường trước thi công; ngoài phạm vi cần liên hệ PM."
}
```

Decoded value:

```text
[Phạm vi sửa chữa PM giao v1]
Hạng mục: 44444444-4444-4444-8444-444444444444
Phiên bản tuyến: 22222222-2222-4222-8222-222222222222
Bộ phân đoạn: 33333333-3333-4333-8333-333333333333
Hệ tham chiếu dọc: UNKNOWN
Phạm vi dọc từ (m): 401
Phạm vi dọc đến (m): 421
Khoảng cách dọc từ đầu tuyến từ (m): -
Khoảng cách dọc từ đầu tuyến đến (m): -
Độ lệch ngang từ (m): 2
Độ lệch ngang đến (m): 3
---
Đánh giá hiện trường trước thi công; ngoài phạm vi cần liên hệ PM.
```

## Changed files

- src/api/services/acceptanceService.ts
- src/api/services/fastTrackFormSources.ts
- src/api/services/fastTrackService.ts
- src/api/services/fieldCreateCommands.ts
- src/api/services/repairService.ts
- src/pages/(pm)/AssignCrew.tsx
- src/pages/(pm)/fast-track/FastTrackDispatchModal.tsx
- src/pages/(pm)/field-tasks/FieldTaskReadDetails.tsx
- src/pages/(pm)/field-tasks/MeasurementsTab.tsx
- src/pages/(pm)/repair-proposals/ProposalChainageMap.tsx
- src/pages/(pm)/repair-proposals/ProposalChainagePicker.tsx
- src/pages/(pm)/repair-proposals/ProposalSourcePanel.tsx
- src/pages/(pm)/repair-proposals/RepairSubmissionDetails.tsx
- src/pages/(pm)/repair-proposals/proposalChainageContext.ts
- src/utils/proposalMapChainage.ts
- tests/assignCrewUi.test.mjs
- tests/fastTrackDispatchDisplay.test.mjs
- tests/normalAssignmentJournal.test.mjs
- tests/proposalMapChainage.test.mjs
- src/api/services/repairLocationInstructions.ts
- src/pages/(pm)/field-tasks/TaskLocationSummary.tsx
- src/pages/(pm)/repair-proposals/RepairLocationPanel.tsx
- src/utils/taskLocationInstructions.ts
- tests/repairLocationInstructions.test.mjs
- tests/taskLocationCommands.test.mjs
- tests/taskLocationInstructions.test.mjs
- docs/CHAINAGE-ALL-MODES-ACCEPTANCE.md

## Remaining verification limits

- No Mobile implementation/E2E or real task creation/assignment/repair approval was performed. Mobile must implement the identical v1 parsing convention.
- UNKNOWN official repair frame prevents trustworthy repair outside-distance calculation on present data; a reliable longitudinal discriminator/source is needed before enabling that comparison. No Backend change is part of this work.
- Historical/current binding metadata insufficiency intentionally shows insufficient evidence. No current geometry is substituted for historical pinned data.
- GitHub checks/deployment status and final commit SHA are reported after push in the chat; this document is committed before those external results exist.
