# RoadGuard Web PM/Supervisor — V2 delivery audit

Date: 2026-12-02
Branch: `feature/roadguard-ui-performance`
Latest application source commit: `4ab63b0`
Handoff starting HEAD: `7a4f5b3`
Backend/runtime used for the latest browser checks: Ubuntu production preview with the configured WebSession and existing server proxy. No production mutation was sent.

## Bàn giao cuối ngày 02/12/2026

Triển khai và benchmark dừng ở trạng thái hiện tại theo yêu cầu. Đợt bàn giao kiểm tra lại mã và ghi nhận số đo đã có. Nhánh bàn giao là `feature/roadguard-ui-performance`. Bảng và các checkpoint cũ phía dưới lưu bằng chứng theo đúng bản dựng đã đo. Mức nghiệm thu hiện hành nằm trong [ma trận Master Spec](ROADGUARD-SPEC-COMPLIANCE.md).

### Chức năng và tối ưu đã xác minh

- **AI Review PM.** Danh sách hiển thị 10 phát hiện đầu, tải video song song và nối từng nhóm 10 cho đến hết. Deep link ngoài trang đầu, phát khung thật, tua và GPS nguồn đã kiểm trên fixture PM. Các ca hồi quy viewport bao phủ bbox theo frame, giữ selection khi nối trang và hành vi auto-pause theo candidate đã xác minh. Trên fixture 252 phát hiện, bản tối ưu hiện 10 mục đầu sau 4,26–4,72 s ở 5/5 lượt. Hai lượt baseline có dữ liệu mất 56,69–59,55 s, ba lượt baseline còn lại lỗi đọc danh sách. Bản tối ưu tải đủ 252 mục sau 72,87–74,95 s ở 5/5 lượt. [AI-PERF](ROADGUARD-AI-PERFORMANCE.md)
- **Video và truyền tệp.** Preview video dùng URL native và WebSession. Nguồn thật trả HTTP 206 cho Range hợp lệ và 416 cho Range vượt tệp. Kiểm tra cục bộ đạt cho bảo toàn byte và SHA-256 khi tải, signed PUT theo part và journal. [Kết quả kiểm tra](ROADGUARD-TEST-RESULTS.md) · [Range audit](../artifacts/roadguard-ai-perf/media-audit.json)
- **Biên bản bàn giao Giám sát.** Commit riêng `79facf1` bổ sung chọn hồ sơ và xem PDF gốc theo `fileId`. DKD và DS2 mở đúng PDF sau F5 qua WebSession với HTTP 200 và `application/pdf`. Cả hai có 0 GET nội dung đích trước khi bấm xem. Các trạng thái danh sách rỗng, nhiều hồ sơ, thiếu tệp và lỗi tải 403/404 chưa có fixture live. [Hai lượt kiểm PDF](../artifacts/roadguard-handover-pdf/supervisor-1bb19f0.jsonl)
- **Đọc dữ liệu, giao diện và GIS.** Danh mục Dự án chồng lấp lượt đọc hồ sơ và thống kê. Có 28/30 cặp dữ liệu chính, trung vị giảm ở sáu nhóm vai trò/chế độ với cùng số GET tương ứng. Danh sách Proposals giảm đọc chi tiết kế hoạch trong đường đọc đã tối ưu. Cặp Giám sát 4225/4226 sạch hiển thị 10 hàng sau 27,187 → 22,236 s với 102 GET mỗi bản và 0 GET kế hoạch hạng mục. Kết quả PM RPT‑09 đã bàn giao giữ mức 10 → 6 GET qua 5 cặp. Lịch khảo sát dùng giờ Việt Nam và dữ liệu lịch thật. Bốn màn báo cáo/RPT‑09 đã kiểm hết tràn ngang ở 390 px và thao tác menu bằng bàn phím. PM trên dự án mã 12 đã kiểm MapLibre hiển thị tuyến và sáu phân đoạn. [Benchmark](ROADGUARD-PERFORMANCE-BENCHMARK.md) · [Responsive](../artifacts/roadguard-r19-responsive/samples.json)

### Hồi quy cuối và phạm vi chưa nghiệm thu

- Typecheck `tsc -b --pretty false`, `npm run build`, `node --test tests/*.test.mjs` (56/56) và `git diff --check` đạt. Các kiểm tra riêng đạt cho viewport AI, 6 ca video nguồn, 10 ca hồ sơ dự án, 6 nhóm upload và 12 nhóm export. Các ca ghi và truyền tệp trong nhóm này chạy với harness. Vite còn cảnh báo chunk trên 500 kB. [Kết quả chi tiết](ROADGUARD-TEST-RESULTS.md)
- **R20 `IMPLEMENTED_UNVERIFIED`.** Log lịch sử có 76/80 cặp hợp lệ trên 38/40 nhóm. Mốc lịch sử lấy từ API. Các log bổ sung dùng mốc dữ liệu hiển thị theo từng màn. Khảo sát PM, một cặp mỗi chế độ giữa `24de510` và `4ab63b0`, hiện 20 hồ sơ và 4 mục lịch ở cả hai bản. Cold 4,05 → 4,30 s với 11 GET, F5 4,38 → 5,19 s với 11 GET, warm 3,17 → 2,98 s với 9 GET. Sáu lượt không có lỗi HTTP hoặc request hủy. Mốc sẵn sàng của lịch quan sát bộ lọc và hai nút đổi khoảng, với 8–10 React root commits và 0 long task trong cửa sổ đo. Các lượt này chưa đủ để kết luận hồi quy Khảo sát. Giám sát chưa có cặp tương ứng. Full Regression trên trình duyệt, full benchmark, ma trận tác vụ/phân quyền, responsive và accessibility trên toàn bộ Web vẫn chưa nghiệm thu. [Bảng R20](ROADGUARD-R20-NAVIGATION.md) · [Mẫu dữ liệu hiển thị](../artifacts/roadguard-r20-business-ready/samples.jsonl)
- **Backend và Storage.** R06 thiếu projection bbox/frame/timestamp và trạng thái ứng viên từ danh sách AI, nên độ phủ marker, auto-pause và thống kê toàn job còn giới hạn. Video nguồn còn chờ đệm và rơi frame. Năm Range 4 MiB nhận đủ HTTP 206, mất 17,37–31,83 s tại đầu nhận proxy sau chunk đầu. Chưa tách được thời gian của mạng, Backend và Storage, và chưa chạy phép đo decoder. Giám sát báo cáo DS2 nhận `403 access_forbidden` ở danh mục export. Hình học phân đoạn DS2 thiếu WGS84 và trả `engineeringSrid: 0`. Các GET timeout/hủy đã lưu bằng chứng, nguyên nhân còn mở. [Blocker và correlation ID](ROADGUARD-BLOCKERS.md) · [Log Range](../artifacts/roadguard-ai-perf/range-delivery.jsonl)
- **Fixture còn thiếu.** Các ca live chưa nghiệm thu gồm ghi occurrence, sửa chữa/giao việc/nghiệm thu, thu hồi quyền, ghi nhãn AI, upload multipart, export/ZIP/manifest/checksum và các trạng thái PDF ngoài luồng DKD/DS2. Nhật ký hoạt động còn có nguồn lịch sử chỉ trả dữ liệu một phần. [Ma trận đối chiếu](ROADGUARD-SPEC-COMPLIANCE.md) · [Lưu trữ và R20](ROADGUARD-R20-FINDINGS.md)

Các log Range và Khảo sát dùng trực tiếp trong bàn giao nằm trên nhánh. Artifact lịch sử ngoài Git, gồm ảnh, log cũ và đầu ra phụ, được giữ tại thư mục làm việc. `NEXT=HANDOFF_STOPPED`.

## Status

| Group | Status | Evidence |
| --- | --- | --- |
| R00 | IMPLEMENTED_UNVERIFIED | Existing reports, source review, build and focused regression |
| R01 | IMPLEMENTED_UNVERIFIED | Warm Minimalism shell commits including Supervisor navigation, runtime screenshots and benchmarks pending |
| R02 | IMPLEMENTED_UNVERIFIED_RUNTIME_PARTIAL | `49569e4`, `b2d64c0`, authenticated PM/Supervisor calendar checks, focused calendar tests |
| R03 | IMPLEMENTED_UNVERIFIED | Dashboard catalog GET 3 → 2 in five paired PM observations. KPI timings remain inconclusive |
| R04 | IMPLEMENTED_UNVERIFIED | Runtime screenshots and same-UI comparison on one project at 5 + 5 samples per role. Upload, download and membership scenarios remain open |
| R05 | IMPLEMENTED_UNVERIFIED | Map/canvas sizing and a reduction of roughly five GETs confirmed on Đường số 2, with screenshot evidence from both roles. Save and publish remain open |
| R06 | IMPLEMENTED_UNVERIFIED | Progressive reads and native video start measured. Exhaustive markers and smooth playback remain open |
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
| R17 | IMPLEMENTED_UNVERIFIED | Retained five-pair role samples; report/map screenshots and two alias reads verified. Export remains fixture-dependent |
| R18 | IMPLEMENTED_UNVERIFIED | Research samples retained; RPT-09 unavailable-result state verified for both roles. No approved manifest/ZIP fixture |
| R19 | IMPLEMENTED_UNVERIFIED | `7f5f1c2`, dashboard catalog GET reduction, 3+3 authenticated samples |
| R20 | IMPLEMENTED_UNVERIFIED | 76/80 historical navigation pairs across 38/40 role/route groups. Supplemental business-visible timings cover selected screens. Full acceptance remains open. |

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

## R20 evidence continuation — 2026-12-01

See [per-screen navigation table](ROADGUARD-R20-NAVIGATION.md), [source references](ROADGUARD-R20-PAIRS.csv) and [findings / NEXT](ROADGUARD-R20-FINDINGS.md).

- 246 raw rows retained. 76 paired samples across 38/40 role/route groups. Two pairs per complete group. The observed final-API median is lower on 25 groups and higher on 13; two groups have insufficient error-free pairs. This is not time to main data appearing and not a full performance PASS.
- PM RPT-09 remains 10→6 resources; the supplied prior five-pair result is retained separately from the two R20 pairs. PM profile 6→5, notifications 5→4, project detail 19→17, alignment 35→30. Supervisor alignment 34→29, project detail 21→19, cases 86→85 and RPT-09 6→4. No Acceptance 130→50 reduction is claimed: the anomalous legacy sample was excluded and its retry used 130.
- Supervisor Projects has HTTP 404 on road-geometry-submission in both builds; Supervisor Proposals exceeds the 45 s window and/or hits 15 s request timeouts. These remain partial, with exact log/correlation references in the evidence.
- Targeted Dashboard/AI-inbox diagnostics captured 15 s aborted GETs. Audit timing regression did not reproduce in the diagnostic aggregate. No speculative service fix was made.
- Report aliases and RPT-09 were checked at 1920, 1366 and 390 px. Desktop had no document overflow; narrow width failed. RPT-09 accurately showed unavailable result source. No mutation/export/upload/ZIP fixture was exercised.
- Fresh typecheck, 37 tests and direct Vite Ubuntu production build passed. Full source output matched preview 4214 byte-for-byte. An earlier npm/PowerShell invocation failed because its flags were dropped; this is recorded, not hidden.

NEXT=R19_NARROW_LAYOUT_AND_R20_BUSINESS_READY. R20 stays IMPLEMENTED_UNVERIFIED. No merge into hoang.

## Checkpoint 2026-12-02

- In five runs on the 252-detection fixture, the current build rendered the first 10 in 4.26–4.72 s and all 252 in 72.87–74.95 s. The first unobscured video frame appeared in 8.58–11.44 s. The baseline rendered data and a video frame in two of five runs. The other three failed to load the review list. [AI evidence](ROADGUARD-AI-PERFORMANCE.md)
- The 837,890,547-byte source supported HTTP 206 and returned 416 for an unsatisfiable range. Playback continued to rebuffer. The MP4 has its `moov` after `mdat`, and this fixture needs further storage/network and video-delivery investigation.
- R19 fixed document overflow in the four measured PM/Supervisor report pages at 390 px. The navigation menu remained keyboard operable and restored focus on Escape. [Responsive measurements](../artifacts/roadguard-r19-responsive/samples.json)
- Supervisor Projects displayed nine live project cards at 11.57 s. Its HTTP 404 carried `road_geometry_submission_not_found`, the documented empty result handled by the existing reader. [Business data observations](../artifacts/roadguard-r20-business-ready/samples.jsonl)
- Supervisor Proposals dropped item-planning fetches from the list. The focused compare retains all trials, including timeout on a required items GET. [Business data observations](../artifacts/roadguard-r20-business-ready/samples.jsonl)
- One cold/F5/warm observation now exists for each Projects role. PM displayed four cards in 7.38/7.19/6.46 s. Supervisor displayed nine in 11.98/11.28/25.01 s. The last observation showed a partial-data warning after one package read was aborted. [Projects measurements](ROADGUARD-PERFORMANCE-BENCHMARK.md)
- PM AI opened a deep link outside the first page in 4.45 s, played a real frame, completed a seek using the review control, and displayed source GPS. Video smoothness and complete timeline projection remain open. [AI browser check](ROADGUARD-AI-PERFORMANCE.md)
- Full Node suite passed 54 tests. Typecheck, production Ubuntu build, whitespace check and focused viewport/source video checks passed. Build emitted the existing large-chunk warning.
- The [spec matrix](ROADGUARD-SPEC-COMPLIANCE.md) traces evidence and remaining gaps across A–G and R00–R20. The open phases include live multipart and export fixtures, mutation and scope revocation, visual/accessibility coverage, and the full business-ready benchmark.

NEXT=R20_BUSINESS_READY_AND_R06_MEDIA. Trace slow Supervisor Projects requests, extend business-ready measurements across routes, and continue the AI media matrix and fixture-dependent transfer and mutation checks.

## Checkpoint · Project readiness and original handover PDFs

- Project list request traces identified the serialized repair-package statistics after project facts. `1fc6264` overlaps the two bounded read groups. In clean exploratory measurements all six Projects role/mode cells reached the full card list sooner with matching GET counts. Cold Risk and Reports measurements capture project options. The paired Audit draws capture visible rows with `PARTIAL` source status. [Timings, raw samples and exclusions](ROADGUARD-PERFORMANCE-BENCHMARK.md#r20--đọc-song-song-hồ-sơ-và-thống-kê-dự-án)
- In `79facf1`, Supervisor can open the original PDF on the project warranty card. After F5, DKD and DS2 both returned HTTP 200 for the selected `fileId` through WebSession on click. The nine available projects each contained one attached handover document. No live empty, missing-file or multiple-document fixture was present. [Browser evidence](../artifacts/roadguard-handover-pdf/supervisor.jsonl)
- Typecheck, 54 Node tests and 10 project server-binding checks passed. The cross-menu harness passed both warranty groups and then hit a legacy module-loader failure in its proposal group. [Checks and limitations](ROADGUARD-TEST-RESULTS.md)

NEXT=R20_BUSINESS_READY_AND_R06_MEDIA. Finish the paired Projects comparison from the appended samples, extend the visible-data and Functional Ready markers across workflows, and continue the media and transfer checks. R20 remains `IMPLEMENTED_UNVERIFIED`.

## Checkpoint · Dữ liệu chính và video

- R20 lịch sử giữ 76/80 cặp điều hướng ở 38/40 nhóm PM/Giám sát. Các mốc mới ghi riêng. Dự án có 28/30 cặp, trung vị thời gian hiện đủ thẻ giảm ở cả sáu nhóm vai trò/chế độ với số GET tương ứng giữ nguyên. Dashboard tăng từ 12,54 lên 13,10 s ở PM và 2,85 lên 2,87 s ở Giám sát trong một cặp cold mỗi vai trò. Mẫu Giám sát chỉ ghi nhận một phần KPI. [Benchmark](ROADGUARD-PERFORMANCE-BENCHMARK.md)
- AI-PERF đã xác minh tải theo nhóm 10 và hiển thị đủ 252 mục ở 5/5 lượt current lịch sử. Năm cặp sau đó đo cùng cửa sổ phát 30 giây, với chờ đệm trung vị 22,30 → 20,06 s và seek 2,85 → 6,20 s. Cặp tua tại cùng vị trí ghi HTTP 206 và byte đầu đến gần như nhau, còn chênh lệch sau byte đầu. [Báo cáo AI](ROADGUARD-AI-PERFORMANCE.md)
- PDF bàn giao Giám sát ở commit `79facf1`. Xác minh production `1bb19f0` sau F5 trên DKD và DS2 lưu tại `61c3a70`. Hai lượt dùng đúng mã tệp qua WebSession, trả PDF 200 sau thao tác bấm và hiện viewer. Mẫu thật cho trạng thái rỗng, nhiều hồ sơ, tệp thiếu hoặc lỗi tải vẫn mở. [Bằng chứng PDF](../artifacts/roadguard-handover-pdf/supervisor-1bb19f0.jsonl)
- `24de510` khôi phục tự căn khung MapLibre cho dữ liệu có hình học hợp lệ. Ở dự án mã 12, sau khi chọn dự án mất 2,99 s để hiện tim tuyến và sáu đoạn. Cú bấm định vị tô sáng sau 278 → 56 ms với 4 → 0 lần `setData`. [Cặp GIS](ROADGUARD-PERFORMANCE-BENCHMARK.md#r17--vẽ-và-định-vị-phân-đoạn)
- Typecheck, build, 55 test Node, 10 nhóm KPI/GIS và các bộ kiểm viewport, upload, export, Range đã chạy. [Kết quả và giới hạn](ROADGUARD-TEST-RESULTS.md)

R20 giữ `IMPLEMENTED_UNVERIFIED`. Các phần còn mở gồm mốc dữ liệu chính và mốc sẵn sàng thao tác trên các màn chưa có mẫu, định vị phân đoạn DS2, video nguồn, ca ghi và truyền tệp bằng fixture. [Checklist và NEXT](ROADGUARD-IMPLEMENTATION-PROGRESS.md) · [Blocker](ROADGUARD-BLOCKERS.md)

## Checkpoint · R20 Proposals pair

Cặp `r20-sup-proposals-clean-1` đã hoàn tất trên 4225/4226. Hai bản cùng hiện 10 dòng thật, 102 GET, 0 GET kế hoạch hạng mục và không có timeout, HTTP error hoặc request failure. Mốc dữ liệu chính giảm 27,187 → 22,236 ms, khoảng 18,2%. R06 media, các route R20 khác và các ca cần fixture vẫn còn mở.

NEXT=R06_FIXED_SEEK_AND_R20_BUSINESS_READY. Tiếp tục mốc chunk sau byte đầu, seek cùng vị trí và các route R20 còn thiếu.


## Checkpoint · R20 Dashboard KPI pairs

Cặp PM `r20-pm-dashboard-clean-1` hiện đủ 4 KPI thật ở 13.471 → 13.009 ms, giữ 71 GET. Cặp Giám sát `r20-sup-dashboard-clean-1` hiện đủ 3 KPI thật ở 2.961 → 2.872 ms, giữ 10 GET. Cả hai cặp không có HTTP error, timeout hoặc request failure. Đây là bằng chứng mốc dữ liệu chính của Dashboard theo vai trò, chưa thay thế mốc Functional Ready và full benchmark.

NEXT=R06_FIXED_SEEK_AND_R20_BUSINESS_READY. Tiếp tục fixed-seek R06 và các route R20 còn thiếu. R20 vẫn `IMPLEMENTED_UNVERIFIED`.


## Checkpoint · R20 Notifications pairs

PM hiện 30 thông báo ở 2.268 → 2.228 ms với 3 → 4 GET. Giám sát hiện trạng thái rỗng ở 1.656 → 1.764 ms với 6 → 6 GET. Cả hai cặp không có HTTP error, timeout hoặc request failure. Cặp Giám sát xác nhận empty state của dữ liệu thật. R20 vẫn `IMPLEMENTED_UNVERIFIED`.

NEXT=R06_FIXED_SEEK_AND_R20_BUSINESS_READY. Tiếp tục fixed-seek R06 và các route R20 còn thiếu.

## Checkpoint · R06 fixed-seek và R20 route markers — 2026-12-02

- Cặp `r06-fixed-seek-pm-6` giữ cùng Range `bytes=454230016-`, HTTP 206 và vị trí 100 → 105 s trên 4225/4226. Current nhanh hơn baseline ở mốc 4 MiB, khung và đệm trong cặp này. Cặp trước đó có hướng ngược lại, nên nguyên nhân truyền sau byte đầu vẫn chưa được phân loại.
- R20 bổ sung Audit Trail cho PM/Giám sát, Risk Analytics PM và Reports Giám sát. Audit hiển thị 271/272 dòng với trạng thái `partial`. Risk hiển thị 14 KPI và 6 phân đoạn DS2 ở cả hai bản. Reports hiển thị 9 dự án, 14 KPI và 6 phân đoạn nhưng nhận 403 export ở cả hai bản, kèm 404 hình học rỗng được reader xử lý.
- Tất cả raw rows được append vào `artifacts/roadguard-r20-business-ready/samples.jsonl`. R20 vẫn `IMPLEMENTED_UNVERIFIED` vì còn full matrix, Functional Ready, mutation và fixture-dependent transfer.

NEXT=R06_MEDIA_DELIVERY_AND_R20_FULL_MATRIX. Không merge vào `hoang` trước khi Hoàng duyệt.

## R20 F5 continuation — 2026-12-02

- PM Risk Analytics F5 hiện DS2, 14 KPI và 6 phân đoạn ở 6.749 → 7.143 ms với 35 → 35 GET, không lỗi.
- Supervisor Reports F5 hiện 9 dự án, 14 KPI và 6 phân đoạn ở 10.124 → 24.100 ms. Hai bản giữ 403 export và 404 hình học rỗng; current còn một GET bị hủy. Cặp F5 này không phải cặp sạch.

NEXT=R06_MEDIA_DELIVERY_AND_R20_FULL_MATRIX. Tiếp tục route F5/warm còn thiếu và phân loại request hủy bằng evidence Backend/proxy.

## R20 targeted supplemental routes — 2026-12-02

- Supervisor `projects` bổ sung mốc 9 thẻ thật. Baseline/current lần lượt 24.559/12.329 ms với 49/50 GET. Baseline có 404 hồ sơ hình học rỗng, một GET `work-package` bị hủy và cảnh báo một phần. Current giữ 404 tương tự nhưng không có request failure, vì vậy không ghép cặp sạch.
- Supervisor `proposals` bổ sung cặp sạch 10 dòng thật. Mốc dữ liệu chính 48.855 → 38.427 ms, 145 → 144 GET và 42 → 42 GET kế hoạch hạng mục, không HTTP error, timeout hoặc request failure.

Raw rows nằm trong `artifacts/roadguard-r20-business-ready/samples.jsonl`. Các mốc này không nâng R20 tổng thể khỏi `IMPLEMENTED_UNVERIFIED` vì full matrix, Functional Ready, media và fixture-dependent mutation/transfer vẫn còn mở.

NEXT=R06_MEDIA_DELIVERY_AND_R20_FULL_MATRIX.
