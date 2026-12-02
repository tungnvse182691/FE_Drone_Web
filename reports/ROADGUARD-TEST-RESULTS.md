# ROADGUARD TEST RESULTS

## UI-0 baseline

- npx tsc --noEmit: PASS
- Vite build mode ubuntu: PASS
- node --test tests/*.test.mjs: 31 passed, 0 failed
- git diff --check: PASS
- Runtime role checks: BLOCKED_ENV because the available browser session is expired.
- Screenshot: login route captured in the browser tool. Protected PM/Supervisor screenshots remain pending a valid session.

## UI-1A/UI-1B

- npx tsc --noEmit: PASS
- Vite build mode ubuntu: PASS
- node --test tests/*.test.mjs: 31 passed, 0 failed
- git diff --check: PASS
- Live authenticated role regression: BLOCKED_ENV.

## UI-1 checkpoint

- Tokens and shell changed in commits 545c59c and 04f68a3.
- Build mode ubuntu: PASS.
- TypeScript noEmit: PASS before commit. A second noEmit process became unresponsive during the follow-up invocation and was stopped. The successful build also ran TypeScript compilation.
- Node tests: 31 passed, 0 failed.
- git diff --check: PASS.
- Authenticated PM/Supervisor runtime: BLOCKED_ENV.

## UI-2A checkpoint

- Presentation and Vite build are successful.
- Node tests: 31 passed, 0 failed.
- Diff check: PASS.
- Standalone TypeScript process did not terminate in repeated runs after UI-2A and was stopped. The next checkpoint must rerun TypeScript from a clean process before acceptance.
- Authenticated PM/Supervisor runtime remains BLOCKED_ENV.

## UI-2B/UI-2C checkpoint

- Vite build: PASS.
- Node tests: 31 passed, 0 failed.
- git diff --check: PASS.
- Authenticated PM/Supervisor runtime: BLOCKED_ENV.
- TypeScript standalone invocation remains an environment limitation after repeated hangs. Vite transpilation and prior successful typecheck are recorded, with a clean typecheck required before final project completion.

## UI-3A checkpoint

- Vite build: PASS.
- Node tests: 31 passed, 0 failed.
- git diff --check: PASS.
- Dashboard runtime screenshots and metric source checks require an authenticated role session.

## Backend revalidation 610d9f5

- Authenticated PM and Supervisor runtime: VERIFIED.
- Telemetry: VERIFIED 200 EMBEDDED_SRT with 192 intervals and exact source identity.
- Notification metadata: VERIFIED list response contains all eight nullable keys.
- Occurrence version: MISSING_TEST_FIXTURE because selected plan had no occurrences.

## PERF-1

- TypeScript diagnostics: PASS, 29.17 seconds, Node 22.16.0, TypeScript 5.7.3.
- Vite build: PASS.
- Node tests: 31 passed, 0 failed.
- git diff --check: PASS.

## V2 queue status

- R00: PASS for available runtime evidence with occurrence fixture limitation.
- R01/R02/R03: IMPLEMENTED_UNVERIFIED.
- PERF-1: PARTIAL_BLOCKED due auth/bootstrap epoch revalidation request behavior and pending full benchmark.
- R04 onward: NOT_STARTED.
- NEXT: R04.

## R04/R05

- R04 UI source checks: PASS. Runtime/full visual matrix: IMPLEMENTED_UNVERIFIED.
- R05 UI source checks: PASS. Runtime map/geometry matrix: IMPLEMENTED_UNVERIFIED.
- No new regression in 31 existing tests. TypeScript diagnostics, Vite build and diff-check pass for both groups.

## R06

- UI source checks: PASS. Vite/typecheck/tests/diff-check pass.
- AI runtime telemetry: VERIFIED on BE 610d9f5. AI list/detail first-use performance: BLOCKED_BE because list response provides detectionId/type/confidence while bbox/frame/timestamp are read from candidate facts per detection. No candidate DTO workaround was introduced.

## R07

- UI source checks: PASS. TypeScript, Vite, tests and diff-check pass.
- Runtime: authenticated PM/Supervisor sessions available, but complete matching/triage workflow regression and screenshot matrix are pending.

## R08

- UI source checks: PASS. TypeScript/Vite/tests/diff-check pass.
- Runtime FIELD mutation and cross-role regression still pending.

## R09

- UI source checks: PASS. TypeScript/Vite/tests/diff-check pass.
- Runtime offline revoke/readback regression remains pending.

## R10

- UI source checks: PASS. TypeScript/Vite/tests/diff-check pass.
- Runtime Normal/package create/detail/approval matrix remains pending.

## R10/R11

- Source checks: PASS. TypeScript/Vite/tests/diff-check pass.
- Runtime Normal/FastTrack create, approval, dispatch, 409 and command reconciliation remain unverified.

## R11/R12

- Source checks: PASS. TypeScript/Vite/tests/diff-check pass.
- Runtime dispatch, approval, acceptance and export regression remains pending.

## R12/R13

- Source checks: PASS. TypeScript/Vite/tests/diff-check pass.
- Runtime acceptance/profile/password regression remains pending.

## R14

- Source checks: PASS. TypeScript/Vite/tests/diff-check pass.
- Runtime Supervisor account management, membership and modal matrix remains pending.

## R14/R15

- Source checks: PASS. TypeScript/Vite/tests/diff-check pass.
- Runtime account management, notification mark-read/ACK/scope regression remains pending.

## R15/R16

- Source checks: PASS. TypeScript/Vite/tests/diff-check pass.
- Runtime notification, timeline, retention and legal-hold regression remains pending.

## R17–R18

- Typecheck, Vite production build chế độ Ubuntu, 31 test hiện có và diff-check đạt trên các thay đổi R17 và R18. Build còn cảnh báo chunk trên 500 kB.
- Báo cáo PM và Phân tích rủi ro Giám sát đều đọc được dữ liệu thật, không có HTTP lỗi trong 20 mẫu R17. Hai màn ResearchWorkspace đọc được bộ dữ liệu, panel nhãn chỉ xuất hiện với PM. Rpt-09 mở được ở cả hai vai trò trong lần kiểm GET và chưa tái hiện 500.
- Chrome đã hiển thị ảnh runtime R18 Giám sát ở trạng thái chọn nguồn. Ca screenshot R17 gặp timeout ở Page.captureScreenshot. Chưa có bộ ảnh đối chứng và chưa kiểm ca ghi, manifest hay tải tệp trên fixture được chỉ định.

## R20 continuation từ b9b6f00 — 2026-12-01

- Typecheck diagnostics: exit 0, 22,15 giây. Node suite: 37 pass, 0 fail.
- Direct Vite production Ubuntu build: exit 0, 2.168 modules. Output khớp toàn bộ preview current 4214. Cảnh báo chunk >500 kB còn nguyên. Npm/PowerShell invocation trước đó làm rơi flags và lỗi entry `ubuntu/index.html`; không tính lượt đó là build thành công.
- Ghép 246 dòng thành 76/80 cặp điều hướng cho 38/40 nhóm. Đây là kiểm dữ liệu đo, không phải 76 ca nghiệp vụ đạt. Hai nhóm Sup Projects/Proposals chưa đủ cặp.
- Alias PM risk-analytics, Sup reports và RPT-09 hai vai trò: có heading đúng, map ở report aliases, trạng thái chưa có nguồn kiểm định ở RPT-09; không ghi dữ liệu. 1920/1366 px không tràn document trong bốn ca, 390 px có tràn và không PASS responsive.
- Xem `ROADGUARD-R20-FINDINGS.md` cho lỗi bộ đo, failed GET, fixture và các ca chưa xác minh. Không nâng trạng thái nhóm lên PASS chỉ từ suite/build hay heading.

## 2026-12-02 — AI, menu màn hẹp và danh mục gói

- `npx tsc --noEmit --pretty false`, `node --test tests/*.test.mjs` (54/54), Ubuntu production build và `git diff --check` đạt.
- `tools/check-mission-viewport-streaming.cjs` kiểm chọn tự động trang đầu không dừng/tua lại video đang phát, giữ identity khi append, giữ seek chọn chủ động và bbox đúng mốc. `tools/check-source-video-streaming.cjs` qua năm ca, gồm chỉ mở URL native cho preview, dừng probe cũ, lỗi quyền và SHA-256 tải toàn tệp.
- Kiểm trình duyệt với PM và Giám sát trên bốn màn responsive. Tại 390 px, chiều rộng document là 390, menu có 14 link, Escape trả focus và chuyển trang đóng menu. Xem `artifacts/roadguard-r19-responsive/samples.json`.
- Giám sát kiểm lại DKD và DS2 sau F5 trên production Ubuntu 4220. Mỗi lần bấm xem gửi GET theo `fileId` qua WebSession, trả HTTP 200 `application/pdf` và mở PDF có chữ ký `%PDF-`. Trước thao tác bấm xem chưa có GET nội dung cho tệp đó. Kiểm kê 9 dự án đều có đúng một hồ sơ kèm tệp, nên ca rỗng, nhiều hồ sơ và thiếu tệp vẫn thiếu mẫu thật. [Log trình duyệt](../artifacts/roadguard-handover-pdf/supervisor.jsonl)
- AI, đọc dữ liệu thật và giới hạn test nằm trong [báo cáo AI](ROADGUARD-AI-PERFORMANCE.md) và [đối chiếu spec](ROADGUARD-SPEC-COMPLIANCE.md).
- Upload harness passed six groups, including byte identity and checksum for `Uint8Array.subarray`, signed PUT and journal behavior. Export harness passed 12 groups. Live upload and export writes still need an authorized fixture.
- A PM browser check played and presented a video frame, completed the Tiến 5 giây seek and displayed source GPS after a deep link outside the first batch. Projects cold/F5/warm ran once for each role. One Supervisor warm sample showed the part-data alert. [AI result](../artifacts/roadguard-ai-perf/ui-acceptance.jsonl) · [Projects results](../artifacts/roadguard-r20-business-ready/samples.jsonl)

## 2026-12-02 · Xác minh PDF, KPI/GIS và video

- `tsc -b --pretty false`, 55/55 test Node, 10 nhóm hồ sơ dự án, 12 nhóm export harness, kiểm viewport và sáu kiểm video nguồn đạt.
- Giám sát tải lại danh mục, mở DKD và DS2 trên production `1bb19f0`, rồi xem PDF. Mỗi lượt trước khi bấm có 0 GET nội dung tệp đích. Sau cú bấm, WebSession gửi GET đúng `fileId`, trả HTTP 200 `application/pdf`, có chữ ký `%PDF-` và viewer hiện. Còn thiếu mẫu thật có nhiều hồ sơ, danh sách rỗng, thiếu tệp và lỗi tải ở màn này. [Hai lượt kiểm](../artifacts/roadguard-handover-pdf/supervisor-1bb19f0.jsonl)
- PM và Giám sát thấy 14 KPI khớp DTO cùng sáu phân đoạn DS2 trên hai bản. Giám sát thấy thêm lỗi quyền của danh mục export. Video PM phát được khung thật, ghi sự kiện tua và còn chờ bộ đệm trong cả hai lượt. [KPI/GIS](ROADGUARD-PERFORMANCE-BENCHMARK.md) · [Video](ROADGUARD-AI-PERFORMANCE.md)

## 2026-12-02 · Hồi quy trên checkpoint `9c8fdf0`

- `npm exec -- tsc --noEmit`, `npm run build` và `node --test tests/*.test.mjs` qua. Node có 55 test qua, 0 lỗi. Build production chuyển đổi 2.169 module và còn cảnh báo chunk trên 500 kB. Repo chưa định nghĩa lệnh `npm run typecheck`; dùng trực tiếp TypeScript.
- Harness đạt 10 nhóm KPI/GIS, 12 nhóm export, 6 nhóm upload, 6 ca video nguồn và kiểm viewport. Kiểm GIS xác nhận vẫn tô sáng và fit đủ hình học phân đoạn, không gọi `setData` khi chọn và xóa nguồn khi đổi phạm vi. Các nhóm upload/export chạy trên transport của harness.
- Năm cặp Chrome dùng nút Phát và Tiến 5 giây trên fixture AI thật. GPS nguồn hiện và hai GET candidate được quan sát ở mỗi lượt. Các kết quả buffering, dropped frames, heap và React commit nằm trong [báo cáo AI](ROADGUARD-AI-PERFORMANCE.md).

## 2026-12-02 · R20 Proposals overlap

- Commit `4ab63b0` tối ưu đọc catalog gói theo dự án với tối đa ba worker, giữ thứ tự và bảo vệ phiên. Node suite hiện có 56/56 test pass và typecheck pass.
- Ba cặp runtime Giám sát Proposals mới chỉ có một cặp baseline/current sạch. Cặp đó hiện 10 dòng, 27,98 → 21,92 s, 102 → 103 GET và không có GET kế hoạch hạng mục. Hai cặp còn lại giữ làm blocker do timeout, hủy request hoặc môi trường từ chối kết nối.

- R06 fixed seek cặp 5 đạt cùng Range/206 và vị trí 100 → 105 s trên cả hai build. Byte đầu 685 → 791 ms nhưng mốc 4 MiB 2,65 → 11,71 s và khung 3,14 → 14,12 s. Đây là bằng chứng cần điều tra truyền/decoder, chưa đủ để gán hồi quy cho FE.

## Fresh verification after `f773a50`

- `node --test tests/*.test.mjs`: 56/56 pass.
- `tsc --noEmit --pretty false`: exit 0. Ubuntu Vite build: exit 0, 2,169 modules transformed, existing >500 kB chunk warnings only.
- Mission viewport/streaming check, source-video Range check, project export harness and project server-facts harness pass. Export and mutation checks remain harness-only for writes and do not replace an authorized live fixture.

- Cặp Giám sát Projects mới đạt 9 thẻ thật trên cả hai bản, 10,22 → 9,85 s và 50 → 50 GET. 404 `road_geometry_submission_not_found` được ghi với correlation ở cả hai lượt và không tạo cảnh báo giao diện.

## Fresh R20 Proposals pair

- Cặp `r20-sup-proposals-clean-1` chạy trên 4225/4226 cùng cấu hình `document`. Hai lượt hiện 10 dòng thật với 102 → 102 GET, 0 → 0 GET kế hoạch hạng mục, không HTTP error, timeout hoặc request failure.
- Mốc dữ liệu chính giảm 27.187 → 22.236 ms. Các lượt lỗi trước đó không bị xóa và không được dùng để suy diễn kết quả cặp sạch.


## Fresh R20 Dashboard pairs

- PM Dashboard: 4 KPI thật, 13.471 → 13.009 ms, 71 → 71 GET, không lỗi hoặc timeout.
- Supervisor Dashboard: 3 KPI thật, 2.961 → 2.872 ms, 10 → 10 GET, không lỗi hoặc timeout.
- Raw rows được append trong `artifacts/roadguard-r20-business-ready/samples.jsonl` với pair IDs `r20-pm-dashboard-clean-1` và `r20-sup-dashboard-clean-1`.


## Fresh R20 Notifications pairs

- PM: 30 thông báo, 2.268 → 2.228 ms, 3 → 4 GET, không lỗi hoặc timeout.
- Supervisor: empty state, 1.656 → 1.764 ms, 6 → 6 GET, không lỗi hoặc timeout.
- Raw rows được append trong `artifacts/roadguard-r20-business-ready/samples.jsonl` với pair IDs `r20-pm-notifications-clean-1` và `r20-sup-notifications-clean-1`.

## Fresh verification — 2026-12-02 checkpoint `f369e3e` + R20 evidence

- `npx tsc --noEmit --pretty false`: exit 0.
- `node --test tests/*.test.mjs`: 56/56 pass, 0 fail.
- `npm run build`: exit 0, Vite transformed 2,169 modules. Existing warning remains for chunks larger than 500 kB.
- `git diff --check`: exit 0. The command reports only line-ending normalization warnings for appended JSONL/Markdown files.
- `tools/check-mission-viewport-streaming.cjs`: PASS.
- `tools/check-source-video-streaming.cjs`: 6/6 PASS.
- `tools/check-project-exports.cjs`: 12 workflow groups PASS; runtime mutation remains `NOT_RUN` because no authorized fixture was used.
- Runtime R20 evidence appended for PM/Supervisor Audit Trail, PM Risk Analytics and Supervisor Reports. Supervisor Reports retains two real HTTP permission/empty-source responses and is not labeled clean.

- R20 F5 PM Risk Analytics: 14 KPI, 6 phân đoạn, 35 GET ở cả hai bản, không lỗi.
- R20 F5 Supervisor Reports: 403/404 giữ nguyên theo Backend; current có một GET bị hủy. Cặp được lưu nhưng không tính là pass.

## Kiểm tra bàn giao ngày 02/12/2026

Kiểm tra lại trên nhánh `feature/roadguard-ui-performance`, từ HEAD `7a4f5b3` với phần source ứng dụng tại `4ab63b0`.

| Kiểm tra | Kết quả |
| --- | --- |
| `tsc -b --pretty false` | Exit 0 |
| `npm run build` | Exit 0, 2.169 module. Vite còn cảnh báo chunk trên 500 kB. |
| `node --test tests/*.test.mjs` | 56/56 đạt, 0 lỗi, 0 bỏ qua |
| `check-mission-viewport-streaming.cjs` và `check-source-video-streaming.cjs` | Kiểm viewport đạt, 6/6 ca video nguồn đạt |
| `check-project-server-facts.cjs`, `check-coverage-document.cjs`, `check-project-exports.cjs` | 10 ca hồ sơ, 6 nhóm upload và 12 nhóm export đạt trong harness. Ghi và truyền tệp live vẫn chưa nghiệm thu. |
| `node --check` cho ba công cụ R06/R20 đã lưu | Exit 0. Phần chẩn đoán decoder chưa chạy trên trình duyệt. |
| `git diff --check` | Exit 0 |

Lượt bàn giao dùng các mẫu runtime đã ghi. Full Regression trên trình duyệt và full benchmark giữ trạng thái chưa nghiệm thu.
