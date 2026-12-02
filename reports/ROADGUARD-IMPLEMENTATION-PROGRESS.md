# ROADGUARD IMPLEMENTATION PROGRESS

- Task: UI-1A and UI-1B after UI-0.
- Branch: feature/roadguard-ui-performance.
- Base: b54979962708cf6603b757d20d49e3aa6c1a9115.
- UI-0 inventory: recorded in reports/ROADGUARD-UI-INVENTORY.json.
- UI-0 verification: typecheck, build, 31 tests and diff-check passed.
- Runtime: Vite Ubuntu at https://localhost:3000 with the configured server proxy. Protected PM/Supervisor runtime was not authenticated in the available browser session.
- UI-1A: shared tokens, Roboto headline mapping, warm palette and motion rules updated.
- UI-1B: app shell dimensions and shared header/sidebar/button presentation updated.
- Next: focused screenshots and runtime checks with valid PM/Supervisor sessions, then UI-2A.

## UI-1 checkpoint

- UI-1A commit: 545c59c, pushed to origin/feature/roadguard-ui-performance.
- UI-1B commit: 04f68a3, pushed to origin/feature/roadguard-ui-performance.
- Shared tokens and motion rules follow the approved Warm Minimalism palette and B6 animation restrictions.
- App shell updates preserve routes, menu entries and handlers. Authenticated role screenshots and live action matrix remain BLOCKED_ENV until valid PM/Supervisor sessions are available.
- Build after UI-1 changes: PASS. TypeScript noEmit and 31 tests: PASS. git diff --check: PASS.
- No performance improvement claim is made for UI-1. Perf metrics remain pending focused runtime measurement.

## UI-2A checkpoint

- Commit: 098275c, pushed to origin/feature/roadguard-ui-performance.
- Added presentation-only day/week/month calendar views alongside the existing list/cards.
- Preserved activeTab semantics, route filter, search, PLAN/TASK grouping, deep-link selection and existing detail handler.
- Records without a parseable flight time remain visible in a no-time notice and the list path.
- Vite production transform/build: PASS.
- Node tests: 31 passed, 0 failed.
- git diff --check: PASS.
- TypeScript runner became unresponsive in repeated standalone invocations after the UI-2A source change and was stopped. No type error was emitted. This is recorded as an environment verification limitation, not a pass claim.
- UI-2B and UI-2C remain in progress.

## UI-2B/UI-2C checkpoint

- UI-2B commit: 8ed9cc8, survey detail modal presentation refined.
- UI-2C commit: c0ed94d, survey and create-survey headers refined.
- Both commits pushed to origin/feature/roadguard-ui-performance.
- Preserved occurrence/detail actions, role guards, form fields, validation and service calls.
- Vite build: PASS. Node tests: 31 passed, 0 failed. git diff --check: PASS.
- Authenticated runtime remains BLOCKED_ENV. Standalone TypeScript runner remains unstable in this environment and is rerun from a clean process before final checkpoint.

## UI-3A checkpoint

- Commit: f969a6a, pushed to origin/feature/roadguard-ui-performance.
- PM dashboard KPI presentation now uses shared Warm Minimalism classes without inline gradients, card scale animation or page-specific motion block.
- Metric sources, values, routes, error states and handlers remain unchanged.
- Vite build: PASS. Node tests: 31 passed, 0 failed. git diff --check: PASS.
- Authenticated PM/Supervisor runtime and dashboard metric timing remain BLOCKED_ENV.
- UI-3B and UI-3C remain pending.

## Backend revalidation 610d9f5

- PM WebSession: GET /auth/web/session 200 before telemetry, telemetry, and session after. Correlations were captured in the runtime log without credentials.
- Telemetry: GET /projects/{projectId}/ai-videos/{workId}/telemetry returned 200, EMBEDDED_SRT, positionMeaning DRONE_REFERENCE_NOT_GROUND_LOCATION, 192 intervals, and valid startMs/endMs/latitude/longitude fields. FE integration already uses cookie credentials and exact work/attempt/sourceVideo matching.
- Notification metadata: PM and Supervisor list GET returned metadata with all eight nullable keys. FE NotificationHandoffHub reads eventCode, senderKind, projectId, taskId, taskProjectId, taskCode, datasetId and assessmentId through the existing mapping.
- Occurrence version: selected GET survey plan returned no occurrences array with data. occurrence version/delayed-read/write remains MISSING_TEST_FIXTURE, not a Backend contract failure.
- TypeScript runner: tsc --noEmit --diagnostics completed with exit 0 in 29.17 seconds using Node 22.16.0 and TypeScript 5.7.3. The prior hangs were process-runner contention, not a source error.

## PERF-1 checkpoint

- Commit: 7374003, pushed to origin/feature/roadguard-ui-performance.
- Scoped survey project catalog read cache keyed by authEpoch/user/role with 30-second freshness and in-flight deduplication.
- No API, permission, payload or mutation changes.
- TypeScript diagnostics: PASS. Vite build: PASS. Node tests: 31 passed, 0 failed. diff-check: PASS.

## V2 queue transition

- V2 package read from START-HERE, Master Spec V2, Implementation Plan V2 and five references.
- R00: PASS for source/runtime evidence. PM/Sup session 200, telemetry 200 EMBEDDED_SRT, metadata eight keys. Occurrence version remains MISSING_TEST_FIXTURE.
- R01: IMPLEMENTED_UNVERIFIED. Tokens/shell commits exist, but board-level visual and authenticated regression require final R01 pass.
- R02: IMPLEMENTED_UNVERIFIED. Calendar/detail/create header commits exist. Calendar still needs raw date/time grid, real occurrence fixture and authenticated visual regression.
- R03: IMPLEMENTED_UNVERIFIED. PM dashboard presentation commit exists. Supervisor visual regression and dashboard benchmark remain.
- PERF-1: PARTIAL_BLOCKED. Scoped survey catalog cache commit 7374003 is typechecked, built and tested. Runtime still shows a second catalog request during auth/bootstrap epoch changes. No scope permission is served from cache.
- NEXT=R04

## V2 queue progress

- R04: IMPLEMENTED_UNVERIFIED. Project catalog header, filters, cards, project overview header and highlights received Warm Minimalism/layout cleanup. Source guards/API/handlers untouched. Commit ce1f9a3 and d2c0b14 pushed. Project runtime regression still pending wider role/route sweep.
- R05: IMPLEMENTED_UNVERIFIED. Alignment header/sidebar presentation refined, map/geometry workflows untouched. Commit 3beea24 pushed. Map resize, draft/publish and save guards still need runtime sweep.
- NEXT=R06

## V2 queue progress

- R06: IMPLEMENTED_UNVERIFIED. AI review workspace now has explicit scope summary, main canvas/detection rail layout and board-03 presentation. Telemetry source remains separated from road-defect position. Existing list/detail reader still loads candidate facts per detection because current list DTO lacks bbox/frame/timestamp fields, so PERF-2A is BLOCKED_BE by contract evidence pending a list DTO with required fields.
- NEXT=R07

## V2 queue progress

- R07: IMPLEMENTED_UNVERIFIED. Intake workspace now uses a master list plus selected-case summary rail, compact Warm Minimalism filters and preserved report/triage/matching handlers. Commit eda4f24 pushed.
- R06 remains IMPLEMENTED_UNVERIFIED with BE list projection blocker BE-R06-AI-LIST-PROJECTION.
- NEXT=R08

## V2 queue progress

- R08: IMPLEMENTED_UNVERIFIED. FIELD measurement workspace received Warm Minimalism table/toolbar/presentation cleanup, preserving task creation, submission, review, assignment, evidence and pagination handlers. Commit 0d9f89c pushed.
- NEXT=R09

## V2 queue progress

- R09: IMPLEMENTED_UNVERIFIED. Offline coordination now uses concise source scope text and warm selected/detail presentation. Revoke/journal/receipt logic unchanged. Commit 1faf013 pushed.
- NEXT=R10

## V2 queue progress

- R10: IMPLEMENTED_UNVERIFIED. Repair package header and KPI cards now use Warm Minimalism solid surfaces and non-animated presentation, with table/modal/source handlers unchanged. Commit 286e586 pushed.
- NEXT=R11

## V2 queue progress

- R10: IMPLEMENTED_UNVERIFIED. Repair package overview presentation commit 286e586 pushed.
- R11: IMPLEMENTED_UNVERIFIED. FastTrack header presentation commit fe2e272 pushed. Dispatch policy, crew, eligibility and command handlers unchanged.
- NEXT=R12

## V2 queue progress

- R11: IMPLEMENTED_UNVERIFIED. FastTrack header commit fe2e272 pushed.
- R12: IMPLEMENTED_UNVERIFIED. Acceptance overview KPI presentation simplified with Warm Minimalism surfaces. Commit aa4eb2f pushed. Evidence closeout logic untouched.
- NEXT=R13

## V2 queue progress

- R12: IMPLEMENTED_UNVERIFIED. Acceptance overview commit aa4eb2f pushed.
- R13: IMPLEMENTED_UNVERIFIED. Profile workspace redesigned with warm hero/tabs while auth/password handlers remain unchanged. Commit 90821ee pushed.
- NEXT=R14

## V2 queue progress

- R14: IMPLEMENTED_UNVERIFIED. Personnel and permissions header/table presentation switched to Warm Minimalism surfaces and responsive data density, with membership/account handlers and role guards unchanged. Commit 0ca516e pushed.
- NEXT=R15

## V2 queue progress

- R14: IMPLEMENTED_UNVERIFIED. Personnel workspace commit 0ca516e pushed.
- R15: IMPLEMENTED_UNVERIFIED. Notification center heading aligned to Warm Minimalism, metadata/scope/mark-read/ACK handlers unchanged. Commit d52abda pushed.
- NEXT=R16

## V2 queue progress

- R15: IMPLEMENTED_UNVERIFIED. Notification header commit d52abda pushed.
- R16: IMPLEMENTED_UNVERIFIED. Audit and retention/system-control surfaces refined, timeline/hold handlers unchanged. Commit 173fc39 pushed.
- NEXT=R17

## R17–R18

- R17 — Bản đồ và thống kê phân đoạn nằm ngay dưới tổng quan. Commit UI 7e02d79 và commit hiệu năng 3c4b0be. Hai vai trò đã kiểm đường tải dữ liệu chính. Còn thiếu đối chiếu ảnh đủ độ phân giải, ca xuất hồ sơ và các biến thể route phụ.
- R18 — Bộ chọn dữ liệu, lượt xử lý và phát hiện nằm ở cột trái. Khung hình, thông tin phát hiện và công cụ PM nằm ở vùng chính. Commit UI e1f7232 và commit hiệu năng d2624a7. Cả hai vai trò mở được ResearchWorkspace và rpt-09. Còn thiếu ca đổi phát hiện, gán nhãn, manifest và tải ZIP trên fixture được duyệt.
- NEXT=R19. Đối chiếu các phần R01–R18 chưa đủ bằng chứng, ưu tiên đường lịch R02 còn parse ngày hiển thị và dùng bước nhảy tháng 30 ngày. R20 vẫn yêu cầu full regression và full benchmark.

## R02 / R19 / R20 continuation (2026-12-01)

- R02 — IMPLEMENTED_UNVERIFIED_RUNTIME_PARTIAL. Commit `49569e4` replaces the previous display-string parser with raw `plannedStartAt`/`plannedEndAt`, a Vietnam-time day/week/month grid, true month boundaries, cross-midnight splitting, overlap lanes, missing-window list fallback, mini calendar and inline detail panel. `b2d64c0` prevents the URL deep-link effect and click handler from loading the same detail twice. PLAN/TASK, occurrence actions, filters, grouping and record guards remain in the existing detail/action components. Focused tests cover Vietnam timezone, month/year boundary, cross-midnight windows and overlap lanes. Runtime production preview had PM/Sup authenticated week views, 5/5 ready loads per role, 9 and 15 API GETs, no HTTP errors. Screenshot evidence is retained outside Git at `artifacts/roadguard-v2-r02-sup-week.jpg`. CreateSurvey mutation and occurrence write were not exercised because no approved fixture was supplied.
- R19 — IMPLEMENTED_UNVERIFIED. Commit `7f5f1c2` passes the already-read project catalog scope into dashboard survey readers, removing one repeated `/projects` catalog read from that dashboard path without changing API payloads or permissions. A focused source-contract test and the full 35-test suite pass. Three authenticated PM production samples on the old preview observed 3 `/projects` GETs and 4 duplicate endpoint groups. Three samples on the new preview observed 2 `/projects` GETs and 2–3 duplicate endpoint groups. The dashboard route still loads many independent project-scoped sections, so this is a measured reduction, not a claim that all dashboard duplication is removed. Full cold/warm separation, heap, long-task and CLS collection remain pending.
- R20 — IMPLEMENTED_UNVERIFIED. Production build, `tsc --noEmit`, `git diff --check` and 35 tests passed. Authenticated Chrome route smoke visited 28 PM/Supervisor routes on the new Ubuntu production preview with no redirect to login and no role-page alert. This is a route/read smoke, not a full mutation, media, export or storage acceptance. Full benchmark across every route and screenshot matrix remains limited by time/fixture availability.
- NEXT=R20_FINAL_AUDIT. No production mutation, upload, export, or storage operation was sent in this sweep.

## R01, R03 và R04 sau rà soát R20

- R01 — `c2235be` đưa chỉ báo mục đang chọn của Giám sát về cùng tông Warm Minimalism với PM. Còn thiếu bộ ảnh và số đo App Shell ở cả hai vai trò.
- R03 — `3dc7398` dùng danh mục Backend đầy đủ cho các bộ đọc khảo sát, giữ lỗi theo phần và bỏ dữ liệu đọc cũ khi đổi phiên. Kiểm hồi quy bao phủ danh mục đúng, lỗi tải và đổi phiên trước khi đọc theo dự án. Dashboard PM giảm một GET danh mục qua năm cặp lượt. Chưa xác lập cải thiện thời gian tải KPI.
- R04 — `6530e49` chuyển bốn giai đoạn vào lưới trên desktop rộng và gom tài liệu bàn giao, bảo hành và hệ tọa độ vào một cột riêng. `62cd386` gỡ hai GET phân đoạn từng chỉ cấp dữ liệu cho khối UI đã được bỏ trước V2. Hai vai trò mở hồ sơ Đường số 2 bằng WebSession. Mỗi vai trò có năm mẫu trước và năm mẫu sau với cùng UI. Chưa kiểm thay đổi membership, tải lên hoặc tải xuống hồ sơ.
- Typecheck, build production Ubuntu, kiểm whitespace và 37 kiểm thử Node đều đạt trên source đã push.
- NEXT=R05 runtime và rà lại các mục chưa đủ bằng chứng. R20 tiếp tục sau khi xử lý các mục mở.

## R05 — Tuyến và phân đoạn

- `4444075` tách thanh công cụ ra khỏi vùng bản đồ. Cấu trúc bao giữ canvas đúng kích thước khi CSS MapLibre đặt container ở vị trí tương đối. PM đo được 88 → 547 px ở viewport 1920 × 842. Sau khi thu cửa sổ, canvas đo 937 × 595 px ở viewport thực 1710 × 915. Bộ ảnh thực tế ở `artifacts/roadguard-v2-r05`.
- `8c6b8b4` bỏ mount khối chẩn đoán tuyến nhánh vốn luôn ẩn. Ở cùng bố cục, các lượt hoàn tất giảm khoảng năm GET mỗi lần mở. Giữ các API đang phục vụ bản đồ, bộ phân đoạn, tấm khe và guard.
- Typecheck, build production Ubuntu và 37 test Node đạt. PM quan sát được 4/5 lượt trước và 5/5 lượt sau. Giám sát quan sát được 5/5 mỗi bản, một lượt sau có HTTP 500 chưa truy được endpoint từ lần đo này. Chưa nghiệm thu lưu, công bố hoặc đổi phiên bản bằng dữ liệu ghi.
- NEXT=R06. Kiểm payload danh sách phát hiện REAL và đường tới phát hiện đầu tiên bằng WebSession. Đối chiếu lại điều kiện FE có thể tách tải trước khi yêu cầu BE bổ sung projection.

## R06–R07 — Nguồn phát hiện và Hộp thư tiếp nhận

- R06 — GET danh sách REAL xác nhận ba field trên item. Ca loại toàn bộ GET ứng viên khỏi đường tải danh sách đủ trạng thái còn phụ thuộc projection. Bằng chứng và correlation ở `ROADGUARD-BLOCKERS.md`. Còn đường chọn và tải media theo nhu cầu để rà riêng.
- R07 — `420be0e` đặt bộ lọc trong cột riêng cạnh danh sách và vùng hồ sơ đang chọn. `3cc3f34` tái sử dụng danh mục dự án mới đọc trong cùng lần tải. Chữ ký request Case, phạm vi, báo lỗi, cursor và mutation giữ hành vi sẵn có. PM tải 27 hồ sơ phản ánh trong mỗi mẫu, với 33 GET sau sửa so với 34 trước sửa. Ảnh runtime PM ở `artifacts/roadguard-v2-r07/pm-4197.jpg`. Giám sát đăng nhập hợp lệ và mở route, phép đo tự động chưa quan sát được danh sách hoàn tất. Chưa nghiệm thu mở ảnh và thao tác phân luồng trong lần này.
- NEXT=R08. Tiếp tục FIELD và các ca đối chiếu runtime còn mở, gồm Giám sát R07 và R06 media.

## R08 — Danh sách và chi tiết FIELD

- `7dd8b35` gộp số liệu trang vào một dải. Ô số hiển thị dấu gạch trong lúc chưa có dữ liệu trang. Chi tiết có vùng cuộn riêng và giữ tiêu đề, nút đóng, thao tác ở hai đầu. Ảnh PM với dữ liệu thật ở `artifacts/roadguard-v2-r08-pm-detail.jpg`.
- Năm lượt PM trước và sau đều hiển thị 20 nhiệm vụ với sáu GET đến mốc danh sách. Mở chi tiết cho thấy ảnh đo, lý trình quan sát 1 m và số đo 2 mm. Chưa kiểm ảnh có GPS, chuyển Crew và các bước ghi.
- Thử dời GET thành viên tới lúc mở form giảm một GET trên danh sách, đồng thời tăng trung vị chờ ô chọn đội từ 58 ms lên 3.356 ms. Đã hoàn nguyên riêng thử nghiệm và giữ cách đọc hiện tại. Số liệu gốc ở `ROADGUARD-FIELD-SAMPLES.csv`.
- NEXT=R09. Còn kiểm Giám sát và các ca thu hồi quyền, đổi tài khoản và đọc lại sau ghi.

## R09 — Điều phối ngoại tuyến

- `538e3f7` đặt chi tiết thiết bị, gói hoặc cấp quyền bên cạnh danh sách trên desktop rộng. Ảnh PM ở `artifacts/roadguard-v2-r09-pm-detail.jpg`.
- `d4d0db5` hủy GET chi tiết khi người dùng chọn hồ sơ khác hoặc rời phạm vi. GET đối soát sau thu hồi đi theo đường cũ. Năm lượt PM trước và sau, mỗi lượt đọc hai thiết bị và chọn nhanh. Bản sau có một GET bị hủy và một HTTP 200 ở cả năm lượt. Kiểm DOM trên lượt cuối xác nhận chi tiết khớp thiết bị thứ hai. Thời gian mở chi tiết không cải thiện trong mẫu đo.
- Typecheck, build Ubuntu, 37 test và diff check đạt. Chưa kiểm runtime Giám sát và ca ghi cấp quyền hoặc thu hồi.
- NEXT=R10. Đối chiếu tiếp nhóm gói sửa chữa và các khoảng trống R01–R09 trước khi chạy lại R20.

## R10 — Gói sửa chữa

- `341b6cb` đọc đồng thời danh sách hạng mục và kế hoạch của gói. Đường đọc kế hoạch từng hạng mục vẫn dùng danh sách ID trả về. Năm lượt trước và sau ở PM đều tải 20 gói trong dự án Đường số 2 với 70 GET. Trung vị tới danh mục giảm từ 28.688 xuống 21.550 ms.
- `c1710e8` dành cột chính cho hồ sơ và hạng mục, cột phụ cho thao tác và tài liệu. PM mở được modal từ danh mục. Ảnh runtime ở `artifacts/roadguard-v2-r10-pm-detail.jpg`. Một lượt tải trên build UI hết hạn chờ request ở 15 giây, lượt tải lại hiện danh mục. Chưa xác minh endpoint của lượt quá hạn.
- Typecheck, build production Ubuntu, diff check và 37 test Node đạt. Chưa có đối chiếu Giám sát và ca ghi phê duyệt, tạo hạng mục hay xuất hồ sơ trong lượt này.
- NEXT=R11. Tiếp tục tách phần hiển thị phân công theo hồ sơ đang chọn và kiểm đọc theo hai vai trò.

## R11 — Phân công đội thi công

- `cd962f9` đọc danh sách hạng mục của tối đa ba gói song song, giữ thứ tự danh mục và điều kiện `ReadyToAssign`. `d52124f` nhóm đội thi công với hạn hoàn thành trên desktop, giữ nguồn và biện pháp an toàn ở hàng riêng.
- Năm lượt PM mỗi bản đọc 20 danh sách hạng mục trong 26 GET. Trung vị từ điều hướng tới bộ chọn sẵn sàng giảm từ 23.072 xuống 11.074 ms. Hồ sơ mẫu chưa có hạng mục sẵn sàng giao. Đã kiểm trạng thái rỗng và nút giao bị khóa, còn thiếu ca có hạng mục hợp lệ và đối soát sau ghi.
- Typecheck, build production Ubuntu, diff check và 37 kiểm thử Node đạt. Ảnh PM lưu ở `artifacts/roadguard-v2-r11-pm-assign.jpg`. Còn kiểm riêng màn Điều phối nhanh hai vai trò.
- NEXT=R12. Rà cách xếp bằng chứng, lịch sử và thao tác nghiệm thu.

## R12 — Nghiệm thu

- `b72602d` đọc danh sách hạng mục với tối đa ba gói cùng lúc, giữ thứ tự và tiếp tục đối chiếu lịch sử của hạng mục đã nộp. `748ed42` đặt lịch sử cạnh tiêu chí và kết quả nghiệm thu. Ảnh đối chứng giữ vùng riêng trên toàn chiều rộng.
- PM mở chi tiết hồ sơ từ danh mục và thấy vùng ảnh đối chứng cùng tiêu chí trên build 4205. Ảnh lưu tại `artifacts/roadguard-v2-r12-pm-detail.jpg`. Chưa nghiệm thu ảnh nhiều lần nộp, quyết định và thu hồi quyền.
- Typecheck, build Ubuntu, diff check và 37 test Node đạt. Mốc danh mục được quan sát ở 5/5 lượt trước và 4/5 lượt sau. Chưa đo Giám sát.
- NEXT=R13. Kiểm hồ sơ tài khoản và App Shell theo hai vai trò, tiếp tục R14–R20 sau các nhóm còn mở.

## R13 — Hồ sơ tài khoản

- `dce981b` tái sử dụng danh mục thuộc hồ sơ PM để đọc đơn vị công tác. Đọc liên hệ dự án được hủy khi rời màn. Kết quả hồ sơ được kiểm với phiên hiện tại trước khi hiển thị.
- Năm lượt PM trước và sau đều tải được hồ sơ và đơn vị công tác. Trung vị 4.869 → 3.798 ms, 6 → 5 GET. Ảnh PM lưu tại `artifacts/roadguard-v2-r13-pm-profile.jpg`. Typecheck, build production Ubuntu, diff check và 37 test Node đạt.
- Chưa kiểm hết phiên, bắt buộc đổi mật khẩu, gửi thay đổi hồ sơ hoặc đo profile Giám sát sau sửa.
- NEXT=R14. Đo lần đọc danh mục và quyền theo dự án trước khi tối ưu Nhân sự.

## R14 — Nhân sự và phân quyền

- `d1e23de` bố trí dự án được phân công và liên hệ thành hai cột ở modal desktop, với header và footer ngoài vùng cuộn. Giám sát mở đúng người dùng PM, thấy cả liên hệ và phân công. Hai ảnh modal ở `artifacts/roadguard-v2-r14`. PM mở danh sách và thấy bảy hàng trên mẫu đã đọc.
- Năm lượt Giám sát trước và sau đều có 15 hàng và 12 GET. Trung vị 3.776 → 3.919 ms. Mở modal trên một lượt mỗi bản mất 5.632 → 5.693 ms. Chưa có bằng chứng tối ưu thời gian, nên giữ cơ chế đọc hiện có.
- Typecheck, build production Ubuntu, diff check và 37 test Node đạt. Còn ca thay đổi PM chính, thu hồi quyền và phản hồi cũ sau đổi tài khoản.
- NEXT=R15. Tiếp tục bố cục Hộp thư thông báo và đo hai vai trò.

## R15 — Trung tâm thông báo

- `2542468` đưa yêu cầu tiếp nhận và phân công sang cột riêng bên cạnh danh sách thông báo trên desktop. Ảnh runtime PM ở `artifacts/roadguard-v2-r15-pm.jpg`.
- `1a6fd71` dùng chung danh mục dự án của phiên cho tên dự án trong hộp thư và phần tiếp nhận. Phần tiếp nhận chỉ dùng danh mục sau khi đọc thành công, báo lỗi và cho thử lại khi nguồn đọc thất bại.
- PM thấy 30 thông báo trong cả năm lượt mỗi bản. Khi cả danh sách và GET yêu cầu tiếp nhận đã có kết quả, trung vị 3.311 → 2.891 ms và GET 5 → 4. Typecheck, build Ubuntu, diff check và 37 kiểm thử Node đạt. Còn kiểm Giám sát, chuyển dự án và các thao tác ghi.
- NEXT=R16. Tiếp tục rà Nhật ký hoạt động và Lưu trữ hồ sơ.

## R16 — Lưu trữ hồ sơ

- `5149a59` bố trí trạng thái phong tỏa và hạn bảo hành cạnh kết quả đánh giá, với vùng cuộn riêng trong modal. PM và Giám sát mở được chi tiết từ dữ liệu thật. Ảnh lưu trong `artifacts/roadguard-v2-r16` và `artifacts/roadguard-v2-r16-pm-detail.jpg`.
- `809259f` hủy các lượt đọc cũ khi đổi phiên hoặc đóng chi tiết. Danh mục loại khiếm khuyết chỉ tải khi PM mở tab. Đã kiểm mở tab và nhận GET 200.
- Cả hai build hoàn tất năm lượt trên mỗi vai trò. PM bớt một GET danh mục trên tab lưu trữ. Trung vị PM 3.388 → 3.675 ms và Giám sát 4.473 → 4.218 ms. Chưa có căn cứ khẳng định độ trễ giảm. Typecheck, build Ubuntu, diff check và 37 kiểm thử Node đạt.
- NEXT=R17. Kiểm lại ảnh báo cáo và các đường xuất chưa nghiệm thu. R16 còn ca thời điểm đổi phiên trên trình duyệt, Nhật ký và các thao tác ghi.

## R16–R20 — checkpoint tiếp tục từ b9b6f00 (2026-12-01)

Đã đọc Implementation Plan V2 trong gói `roadguard-v2-be8ecc631e8e4a239d42161dda1f58e1`, mục R16–R20; không chạy lại plan V1 hay đặt hàng đợi thứ hai. NEXT trước checkpoint là R17. Nhánh vẫn `feature/roadguard-ui-performance`, HEAD đầu phiên `b9b6f00`, tracked tree sạch; giữ toàn bộ `artifacts/`. Benchmark cũ đã dừng, các preview còn chạy.

| Nhóm | Checklist đã đối chiếu | Còn thiếu / trạng thái |
| --- | --- | --- |
| R16 | Giữ nguyên năm mẫu mỗi build/vai trò và ảnh chi tiết; Audit có thêm cặp điều hướng và đo truy nguyên | Đổi phiên, cursor/PARTIAL và thao tác hold/ghi chưa đủ ca runtime; IMPLEMENTED_UNVERIFIED |
| R17 | Giữ năm cặp mỗi vai trò; đã xem ảnh Reports PM và Risk Giám sát; kiểm alias PM risk-analytics / Sup reports trên current | Export/job/checksum chưa có fixture; bộ ảnh toàn trạng thái chưa đủ; IMPLEMENTED_UNVERIFIED |
| R18 | RPT-09 hai vai trò hiển thị nguồn kiểm định chưa có và KPI gạch; xác nhận R20 PM 10→6 qua hai cặp | Kết quả năm cặp PM phiên trước giữ theo bàn giao, không tái tạo raw; nhãn/manifest/ZIP chưa fixture; IMPLEMENTED_UNVERIFIED |
| R19 | Truy nguyên Dashboard/AI inbox/Audit chậm; alias ở 1920/1366/390 px; desktop không tràn ngang trong bốn ca | 390 px bị tràn, business-ready/peak heap/render/cold-warm còn thiếu; IMPLEMENTED_UNVERIFIED |
| R20 | 246 dòng log, ghép 76/80 cặp cho 38/40 nhóm; tách build 4212 khỏi current 4214; typecheck, 37 test và build Ubuntu đạt | Sup Projects 404, Sup Proposals timeout; không dùng heading/API-end thay thời điểm dữ liệu chính; IMPLEMENTED_UNVERIFIED |

- [x] Ghép theo role + route + pass; giữ nguyên raw, lỗi và mẫu trùng, lưu JSON từng nhóm và CSV có số dòng nguồn.
- [x] Chỉ đo bổ sung ca thiếu/lỗi; sửa bộ đo cho h4 Offline, trạng thái chọn phạm vi CreateSurvey và cảnh báo quyền FastTrack có căn cứ source.
- [x] Loại mẫu Acceptance Giám sát 50 resource chưa đủ bằng chứng; đo lại đúng current pass 2 đạt 130, không tuyên bố tối ưu giả 130→50.
- [x] Giữ bằng chứng giảm GET R16/R17/RPT-09; đóng riêng lỗi công cụ screenshot R17 khi đã có ảnh.
- [ ] Mốc dữ liệu chính hiển thị / First Business Data / Functional Ready / Full Ready: hai log không ghi, không thể suy ra.
- [ ] Full role/action/fixture, media/export/upload/storage, thu hồi quyền và các kích thước/trạng thái chưa kiểm: chưa PASS.

Files đọc: AGENTS.md, Implementation Plan V2 R16–R20, báo cáo/CSV cũ, hai runner/log cũ, Vite config, caller/state của Dashboard, FastTrack, Proposals, Acceptance, Offline, CreateSurvey, RPT-09 và shell. Files sửa: công cụ benchmark/phân tích và báo cáo/evidence; không đổi source sản phẩm, API, permission hay luồng ghi. Chi tiết và tiêu chí phân loại trong `ROADGUARD-R20-FINDINGS.md`; bảng từng màn ở `ROADGUARD-R20-NAVIGATION.md`.

NEXT=R19_NARROW_LAYOUT_AND_R20_BUSINESS_READY. Sửa tràn ngang đã tái hiện với nguyên menu/nghiệp vụ; bổ sung mốc dữ liệu chính có căn cứ source và điều tra hai nhóm Giám sát còn thiếu. Ca ghi/ZIP/upload còn phụ thuộc fixture được phép. Không merge `hoang` trước khi Hoàng duyệt.

## R06, R10, R19–R20 — 2026-12-02

- `28382d1` và `deaebba` đưa danh sách AI sang trang 10 mục, xác minh nguồn video song song với trang đầu và tải đủ 252 phát hiện ở cả năm lượt đo mới. Candidate của mục được chọn hoặc đang thấy được đọc khi cần. Bản sửa giữ phát video khi hệ thống chọn phát hiện đầu. [AI-PERF](ROADGUARD-AI-PERFORMANCE.md)
- `f47468b` giải quyết tràn ngang ở bốn màn đã tái hiện tại 390 px. Kiểm bằng bàn phím và hai vai trò. `79facf1` kiểm PDF bàn giao nguồn tại DKD và DS2 sau F5.
- `ea3fb12` dời phần đọc kế hoạch chi tiết sang luồng chi tiết. Sup Projects có một mốc chín thẻ dự án thật và phân loại được 404. Sup Proposals có mốc mười dòng thực, giảm 40 GET kế hoạch trong các lượt mới hoàn tất. Giữ các lượt timeout trong log.
- Typecheck, Ubuntu production build, 54 test Node, kiểm viewport và 5 kiểm source video đạt. [Đối chiếu spec](ROADGUARD-SPEC-COMPLIANCE.md)
- `01919c6` đổi body part upload sang `Uint8Array.subarray`, giữ cùng vùng bytes đã băm mà không tạo bản sao từng part. `tools/check-coverage-document.cjs` thêm kiểm tra byte view, checksum và signed PUT. `9b9b502` cập nhật assertion export theo trạng thái job BE thực trả.
- PM AI kiểm deep link ngoài trang đầu, Phát, Tiến 5 giây và GPS nguồn bằng thao tác UI trên preview 4220. PM và Giám sát có một lượt cold/F5/warm cho danh mục Dự án. Lượt warm Giám sát có cảnh báo thiếu thống kê khi GET gói sửa bị hủy. [AI-PERF](ROADGUARD-AI-PERFORMANCE.md) · [R20 business-ready](ROADGUARD-PERFORMANCE-BENCHMARK.md)

NEXT=R20_BUSINESS_READY_AND_R06_MEDIA. Xác định request gây chậm đường danh mục Dự án của Giám sát và đo cùng cấu hình trước/sau nếu có bản sửa. Tiếp tục marker nghiệp vụ ở các route khác và ma trận AI qua thao tác UI. F2 có kiểm byte/journal/signed PUT ở harness. Upload, xuất hồ sơ và mutation live còn cần fixture được phép.

## R04 và R20 · Checkpoint đọc danh mục dự án

- `79facf1` giữ chức năng chọn và xem biên bản bàn giao gốc cho Giám sát trong commit riêng. Đã kiểm lại DKD và DS2 sau F5 qua WebSession, chỉ GET nội dung của `fileId` sau khi bấm xem. Kiểm kê 9 dự án đều có một biên bản kèm PDF. [Log](../artifacts/roadguard-handover-pdf/supervisor.jsonl)
- `1fc6264` cho phép nhóm đọc hồ sơ và nhóm thống kê Dự án chạy song song có giới hạn. Trace định vị thời gian chờ trước nhóm GET gói sửa. Lượt thăm dò có đủ thẻ nhanh hơn ở sáu ô vai trò/chế độ, số GET giữ nguyên. Báo cáo và Risk có thêm mốc bộ chọn dự án. Nhật ký có mốc hiển thị `PARTIAL` ở cả hai vai trò. [Kết quả](ROADGUARD-PERFORMANCE-BENCHMARK.md#r20--đọc-song-song-hồ-sơ-và-thống-kê-dự-án)
- Typecheck và 54 test Node đạt. Bộ kiểm hồ sơ dự án đạt 10 nhóm, gồm chồng lấp lượt đọc danh mục, giữ thứ tự trên chi tiết và ngừng lượt xếp hàng sau đổi phiên. Bộ kiểm chéo FastTrack chạy qua hai ca bảo hành rồi dừng tại bộ nạp `../client` của ca proposal. Lỗi đó tái hiện với `ProjectWarrantyCard` trước `79facf1`.
- R20 vẫn `IMPLEMENTED_UNVERIFIED`. Giữ 76/80 cặp điều hướng lịch sử và bằng chứng R16/R17/RPT-09. Các mốc hiện dữ liệu của đợt mới dùng JSONL riêng, có nhãn từng cặp.

NEXT=R20_BUSINESS_READY_AND_R06_MEDIA. Tiếp tục dãy `r20-overlap-*` đang ghi từng lượt ở `artifacts/roadguard-r20-business-ready/samples.jsonl`. Đếm cặp hợp lệ theo vai trò, route và chế độ. Nếu phiên đo dừng, chạy lại đúng cặp thiếu hoặc có lỗi với 4220/4221 trước khi bổ sung mốc KPI/GIS. R06 tiếp tục đo buffering cùng thời lượng phát và dữ liệu khung thật. Các ca transfer/mutation phụ thuộc fixture nằm trong `ROADGUARD-BLOCKERS.md`.

## R04, R06, R17 và R20 · Tiếp tục từ `1bb19f0`

- Nhánh `feature/roadguard-ui-performance`. `b9b6f00` là tổ tiên của HEAD đầu phiên `1bb19f0`. Hai file tracked có thay đổi sẵn là runner R20 và JSONL kết quả. Giữ các artifact đã có. Lượt `r20-overlap-*` dùng 4220 (`9b9b502`) và 4221 (`1fc6264`), ghi riêng từng lượt theo `pair`, vai trò và chế độ.
- `c8d5c9d` giới hạn tải tệp nguồn theo phiên và xác thực HTTP Range. `1bb19f0` chỉ hiển thị KPI từ số đo máy chủ và render trạng thái rỗng khi không có chỉ số tổng quan. Build Ubuntu tại HEAD khớp byte toàn bộ 86 file của preview 4223. Typecheck, 55 test Node, 6 kiểm streaming, kiểm viewport, 10 nhóm hồ sơ dự án, 6 nhóm upload và 12 nhóm export qua. Kiểm upload/export này chạy trong harness.
- Hồ sơ bàn giao nằm trong commit riêng `79facf1`. Bằng chứng đã lưu tại `5652b13`. Nghiệm thu trước đó xác nhận DKD và DS2 sau F5 qua WebSession. Kiểm kê 9 dự án có một hồ sơ kèm tệp mỗi dự án.
- Bộ đo R17 chọn DS2 qua control của màn. KPI dùng thẻ hoặc trạng thái rỗng hiển thị và đối chiếu số thẻ với DTO summary. Mốc GIS ghi canvas nhìn thấy và hàng phân đoạn có nút định vị. Các mốc ghi độc lập trong `selection` của JSONL.

NEXT=R20_BUSINESS_READY_AND_R06_MEDIA. Kiểm các lượt `r20-overlap-*` còn thiếu hoặc lỗi ở 4220/4221 theo cùng cấu hình. Đối chiếu nhóm `r20-kpi-ds2-*` (4220/4223) theo từng mốc, chứng minh layer bản đồ và bổ sung dữ liệu chính của các màn còn thiếu. R06 còn thiếu phép đo video qua UI trên cùng cửa sổ phát, đủ cặp và phân loại dropped frames. Goal toàn bộ vẫn đang thực hiện.

## R06, R17 và R20 · Tiếp tục từ `9c8fdf0`

- `b9b6f00` là tổ tiên của HEAD đầu lượt. Nhánh `feature/roadguard-ui-performance` đã có commit riêng `79facf1` cho PDF bàn giao Giám sát. `61c3a70` lưu nghiệm thu 4223 sau F5 trên DKD và DS2. Ca rỗng, nhiều hồ sơ, thiếu tệp và lỗi tải chưa có mẫu thật. [Log PDF](../artifacts/roadguard-handover-pdf/supervisor-1bb19f0.jsonl)
- Dự án có 28/30 cặp hợp lệ. Trung vị hiện đủ 4 thẻ PM hoặc 9 thẻ Giám sát giảm ở cả sáu ô role/mode, với số GET mỗi ô giữ nguyên. Hai nửa cặp warm lượt 5 gặp lỗi sau retry. Dashboard mới có một cặp cold mỗi vai trò với mốc KPI, trong đó Giám sát chỉ có một phần KPI. [Bảng và mẫu](ROADGUARD-PERFORMANCE-BENCHMARK.md)
- Năm cặp kể từ khi có progressive loading cho thấy chờ bộ đệm trung vị 22,30 → 20,06 s trong cửa sổ phát 30 s. Mốc seek chậm hơn ở bốn cặp. Cặp 100 → 105 s có cùng byte range và mã 206, nhưng khung sau cú bấm đến muộn hơn ở 4223. [Chi tiết AI](ROADGUARD-AI-PERFORMANCE.md)
- GIS trên working tree tách tô sáng khỏi cập nhật GeoJSON. Harness còn 0 lần `setData` khi chọn, so với 4 lần trước. Trên bản 4223 và 4224, trình duyệt báo 14 KPI khớp DTO và sáu hàng phân đoạn. Kiểm lớp MapLibre và độ trễ tô sáng còn mở. [JSONL](../artifacts/roadguard-r20-business-ready/samples.jsonl)

- `24de510` bỏ điều kiện chờ style khi tự căn khung camera và tách thao tác tô sáng khỏi cập nhật nguồn. Dự án mã 12 có sáu đoạn trên canvas sau 2,99 s, tô sáng 278 → 56 ms và 4 → 0 lần `setData`. DS2 thiếu WGS84 phân đoạn và SRID hợp lệ, đã ghi blocker. [So sánh MapLibre](ROADGUARD-PERFORMANCE-BENCHMARK.md#r17--vẽ-và-định-vị-phân-đoạn)

NEXT=R06_FIXED_SEEK_AND_R20_PROPOSALS. Đo mốc chunk trong Range sau byte đầu và giữ cùng vị trí tua. Bổ sung mốc dữ liệu chính cho các route chưa đo, bắt đầu với GET hạng mục bắt buộc của Giám sát Proposals và KPI đầy đủ Dashboard. R20 vẫn `IMPLEMENTED_UNVERIFIED`.

## R20 · Giám sát Proposals sau tối ưu danh mục

- `4ab63b0` giới hạn đọc danh mục gói theo dự án ở ba worker, giữ thứ tự dự án và hủy theo `AbortSignal`/`authEpoch`. Test nguồn xác nhận ba lượt đầu chạy chồng lấp và kết quả vẫn theo thứ tự.
- Ba cặp runtime mới trên 4225/4226 ghi 10 dòng khi lượt hoàn tất. Cặp sạch duy nhất đo 27,98 → 21,92 s, 102 → 103 GET, và 0 GET kế hoạch hạng mục ở cả hai bản. Hai lượt baseline bị hủy/timeout, một lượt current bị từ chối kết nối. Giữ các lượt đó ngoài cặp đạt, không suy thành benchmark đầy đủ.
- UI vẫn hiện 10 dòng thật và thông báo lỗi khi GET bắt buộc timeout. Không nới timeout, giảm phạm vi dữ liệu hoặc dùng dữ liệu giả.

NEXT=R06_FIXED_SEEK_AND_R20_PROPOSALS. Cần thêm cặp baseline/current sạch cho Giám sát Proposals, rồi tiếp tục mốc seek/chunk R06 và các route R20 còn thiếu. R20 vẫn `IMPLEMENTED_UNVERIFIED`.

## R20 · Cặp Proposals sạch sau khi preview ổn định

- Cặp `r20-sup-proposals-clean-1` chạy cùng cấu hình `document` trên 4225/4226. Cả hai bản hiện 10 dòng thật, 102 GET, 0 GET kế hoạch hạng mục, không HTTP error, timeout hoặc request failure.
- Mốc dữ liệu chính là 27.187 → 22.236 ms, giảm khoảng 18,2%. Các lượt timeout/hủy trước đó vẫn được giữ và phân loại riêng trong JSONL.
- R20 Proposals đã có một cặp baseline/current hợp lệ mới. Các route R20 khác, R06 media và các ca fixture-dependent vẫn chưa đủ để nâng trạng thái tổng thể.

NEXT=R06_FIXED_SEEK_AND_R20_BUSINESS_READY. Tiếp tục đo chunk sau byte đầu và seek cùng vị trí trên R06, sau đó bổ sung các route R20 còn thiếu hoặc lỗi với cùng cấu hình.


## R20 · Cặp Dashboard KPI sạch

- Cặp `r20-pm-dashboard-clean-1` đạt 4 KPI thật ở 13.471 → 13.009 ms với 71 → 71 GET. Cặp `r20-sup-dashboard-clean-1` đạt 3 KPI thật ở 2.961 → 2.872 ms với 10 → 10 GET. Cả bốn lượt không có HTTP error, timeout hoặc request failure.
- Mốc này bổ sung dữ liệu chính cho Dashboard hai vai trò. Không thay đổi API, phân quyền hay luồng ghi. R20 vẫn chưa đủ mốc Functional Ready và chưa đủ route để nâng trạng thái.

NEXT=R06_FIXED_SEEK_AND_R20_BUSINESS_READY. Tiếp tục các phép đo R06 fixed-seek và route R20 còn thiếu bằng cùng cấu hình.


## R20 · Cặp Notifications sạch

- PM hiện 30 thông báo ở 2.268 → 2.228 ms với 3 → 4 GET. Giám sát hiện trạng thái rỗng ở 1.656 → 1.764 ms với 6 → 6 GET. Không có HTTP error, timeout hoặc request failure trong bốn lượt.
- Cặp Giám sát là empty state thật theo marker của bộ đo. R20 vẫn `IMPLEMENTED_UNVERIFIED` vì chưa đủ Functional Ready và full route matrix.

NEXT=R06_FIXED_SEEK_AND_R20_BUSINESS_READY. Tiếp tục fixed-seek R06 và các route R20 còn thiếu.

## R06 fixed-seek và R20 route markers — 2026-12-02

- R06 fixed-seek pair `r06-fixed-seek-pm-6` đã đo cùng vị trí 100 → 105 s trên 4225/4226. Hai bản dùng cùng Range/206. Current nhanh hơn baseline ở mốc 4 MiB, khung và đệm trong cặp này. Cặp 5 trước đó có hướng ngược lại, nên chưa phân loại hồi quy FE.
- R20 bổ sung mốc dữ liệu chính cho Supervisor Audit Trail, PM Audit Trail, PM Risk Analytics và Supervisor Reports. Audit hiển thị 272/271 dòng `partial`; Risk hiển thị 14 KPI và 6 phân đoạn DS2 ở cả hai bản; Reports hiển thị 9 lựa chọn dự án, 14 KPI và 6 phân đoạn nhưng giữ 403 export cùng 404 hình học rỗng.
- Các ca mới được append ngay vào `artifacts/roadguard-r20-business-ready/samples.jsonl`. Không thay đổi API, nghiệp vụ, phân quyền hoặc dữ liệu giả.

NEXT=R06_MEDIA_DELIVERY_AND_R20_FULL_MATRIX. Tiếp tục phân loại throughput/decoder của fixed-seek, bổ sung các route R20 còn thiếu theo marker dữ liệu chính và giữ các ca export/mutation/upload phụ thuộc fixture ở trạng thái blocker.

## R20 F5 bổ sung — 2026-12-02

- Đã đo F5 PM Risk Analytics và Supervisor Reports trên 4225/4226. PM Risk giữ 14 KPI, 6 phân đoạn DS2 và 35 GET ở cả hai bản. Supervisor Reports giữ các phản hồi 403/404, còn current có một GET bị hủy nên chưa đạt cặp sạch.
- Raw rows được append ngay vào `artifacts/roadguard-r20-business-ready/samples.jsonl`.

NEXT=R06_MEDIA_DELIVERY_AND_R20_FULL_MATRIX. Không nâng R20 lên PASS từ cặp Reports F5 có request failure.

## R20 targeted supplemental routes — 2026-12-02

- Đã chạy lại các route Giám sát còn thiếu bằng cùng Chrome/WebSession và hai bản preview 4213/4214. `projects` hiện 9 thẻ và 49 → 50 GET. Baseline có `404 road_geometry_submission_not_found`, một GET `work-package` bị hủy và cảnh báo một phần dữ liệu, nên không ghép thành cặp sạch. Current có 9 thẻ, cùng 404 hình học rỗng nhưng không có request failure.
- `proposals` hiện 10 dòng ở cả hai bản, 145 → 144 GET và 42 → 42 GET kế hoạch hạng mục. Hai lượt không có HTTP error, timeout hoặc request failure. Mốc dữ liệu chính 48.855 → 38.427 ms, current nhanh hơn.
- Raw rows được append vào `artifacts/roadguard-r20-business-ready/samples.jsonl`. Hai route này bổ sung bằng chứng mốc dữ liệu chính, chưa thay thế full matrix hoặc các ca `Functional Ready`/mutation.

NEXT=R06_MEDIA_DELIVERY_AND_R20_FULL_MATRIX. Tiếp tục phân loại throughput/decoder R06, bổ sung mốc F5/warm còn thiếu và giữ `projects` baseline cùng các ca export/mutation/upload/ZIP ở trạng thái blocker.

## Bàn giao cuối ngày 02/12/2026

- Dừng triển khai và benchmark. Source ứng dụng chốt tại `4ab63b0` và biên bản PDF Giám sát ở commit riêng `79facf1`.
- R06 giữ 5 mẫu Range 206 đủ 4 MiB. Decoder chưa đo. R20 giữ ba cặp Khảo sát PM cold/F5/warm đã lưu và chưa có cặp Khảo sát Giám sát. Trạng thái R06/R20 vẫn `IMPLEMENTED_UNVERIFIED`.
- Typecheck, build, 56 regression tests và các kiểm tra cục bộ viewport, video nguồn, hồ sơ, upload và export đã đạt. Phạm vi runtime còn thiếu và các phụ thuộc Backend/Storage nằm trong [báo cáo bàn giao](ROADGUARD-FINAL-REPORT.md) và [blocker](ROADGUARD-BLOCKERS.md).

NEXT=HANDOFF_STOPPED.
