# Progress

## Checkpoint `dbf15ab`

- P03/P09 ưu tiên Gói sửa chữa trong hàng đợi PM Dashboard. Giữ điều kiện hoãn đọc nền và query in-flight hiện có. Cặp A/B T2 5153 → 4673 ms, đích 2714 → 1997 ms, tổng 7957 → 6730 ms. Kiểm thử regression 269/269, typecheck, Ubuntu build và diff check thành công. Cần thêm mẫu và kiểm F5/invalidation. [Benchmark](BENCHMARK.md)
- P01 PM Kênh Đông đọc đủ 252 trong 34856 ms. 7 GET current decision, 252 GET facts. Lượt Playwright tiếp theo đủ 252 trong 48628 ms, 4/5 lần chọn khớp timestamp video, chưa xác minh overlay. Chưa đạt 5 s. NEXT xác minh overlay/GPS, warm/F5 và các ca còn mở.
- Dashboard Sup runtime đạt T1 1810 ms nhưng dữ liệu chiều dài và chỉ số repairItemsByStatus chưa đầy đủ. NEXT tiếp tục kiểm phạm vi và các route có dữ liệu độc lập. T2/T3 chưa xác định.

## Checkpoint hiện hành `9fd9b22` — 06/12/2026

- P03 `TARGET_NOT_MET` về tốc độ. Dashboard PM đã commit phần tách catalog/items. Hai cặp A/B cùng HTTPS origin và cùng 8 dự án xác minh KPI `[7,0,4,8]`, 3 dòng ban đầu, GET 60 → 55. T2 p50 (2 mẫu mỗi bản) 5.193 → 4.431 ms. Một lượt riêng mở rộng 3 → 8 gói trong 1.427 ms, thu gọn còn 3, KPI giữ nguyên. Mốc sẵn sàng màn Gói sửa chữa sau click chậm hơn 1.528 → 2.398 ms. Còn kiểm F5, quay lại, lỗi items và invalidation runtime.
- P01 `TARGET_NOT_MET`. Mốc A/B đủ 252 tại `d01b1d9` là 33,794 s, giảm từ 51,298 s. Lượt mới tại `9fd9b22` sau khởi động lại preview đạt 41,186 s, đủ 252 facts, 7 current decision, 5 Defect và 45–64 ms tới DOM của ba lần chọn. Frame, GPS, warm/F5, đổi job và thay đổi decision từ phiên khác chưa nghiệm thu. Lượt Playwright kiểm video sau cùng timeout tại điều hướng review.
- Transport `BLOCKED_EXTERNAL` cho các lượt không có HTTP response. Preview chung hoàn thành 9 GET WebSession ẩn danh và 5 lượt Dashboard. Sau đó GET WebSession qua preview timeout/ECONNRESET trong khi Ubuntu trực tiếp trả 401. Chưa xác định được nguyên nhân vòng đời socket. Tái sử dụng pool chưa chứng minh loại bỏ lỗi TLS.
- P00/P02/P04–P11 giữ toàn bộ kết quả và các ca còn mở ở bảng lịch sử bên dưới. Kiểm lại `npx tsc -b --pretty false`, `node --test tests/*.test.mjs` (268/268) và `node node_modules/vite/bin/vite.js build --mode ubuntu` thành công trên code `9fd9b22`. Lượt Dashboard Sup cuối timeout ở login. NEXT kiểm AI PM frame và cache, transport sau thời gian idle, Dashboard Sup và các route độc lập còn thiếu mẫu.

Các mốc lịch sử 165,73 s (AI) và 13,10 s (Dashboard) vẫn có giá trị truy nguyên. [Benchmark](BENCHMARK.md) · [Acceptance](ACCEPTANCE.md).

## Tiếp tục sau `e21cd4e`

- Transport · Vite chế độ Ubuntu tái sử dụng HTTPS socket với tối đa 8 kết nối và 4 kết nối rảnh. Preview p50 WebSession ẩn danh giảm 808 → 197 ms. p95 1.094 → 1.124 ms, 48/48 lượt preview nhận đúng 401. Build gồm typecheck, 266/266 regression và `git diff --check` qua. [Benchmark](BENCHMARK.md)
- P01 · Facts REAL vừa xác minh cho phép bỏ GET current decision riêng khi cả disposition và version đều là null tường minh. Chrome PM Kênh Đông, cùng job 252 và cùng cấu hình kết nối, giảm 252 → 7 GET current decision và 51,298 → 33,794 s tới Full Data Ready. Build Ubuntu gồm typecheck, 267/267 regression và diff check qua. P01 vẫn `TARGET_NOT_MET`.
- NEXT · Đo AI mở lại, chọn khi đang tải và frame/GPS PM. Rà chuỗi đọc gói sửa chữa trên Dashboard PM, rồi tiếp tục các ca runtime P00–P11 còn mở.
- P10 · Hai PDF demo đọc được metadata, mỗi tệp một trang, PDF 1.4, không mã hóa. Hai geometry draft parse được JSON. Các ca tạo dự án, upload và publish real vẫn cần định danh fixture ghi. [Blockers](BLOCKERS.md)

## Checkpoint sau `2161bb1`

- P00/P03/P11 · `436a524` kiểm kê và chạy 111 entry, alias, redirect, tham số, quyền và Back/Forward trong memory router. Build gồm typecheck, 266/266 regression và diff check đã qua. Trình duyệt đã kiểm thêm 6 lượt deep link ẩn danh ở hai viewport.
- P01 · PM Kênh Đông đọc lại job 252. Hai lượt bị chặn ở bước mở task/dataset. Lượt thứ ba nhận đủ 252 ID và cần retry hai chi tiết trước khi UI ghi nhận đủ. Bốn lựa chọn sau đó đọc từ dữ liệu đã xác minh, 16–62 ms. Mốc trước đó 165,73 s vẫn chưa đạt mục tiêu 5 s. NEXT đo lại đủ mẫu, kiểm media PM theo frame/GPS và quyết định trên fixture ghi được chỉ định.
- P04 · `2a49d61` chia sẻ GET hình học theo project, phiên và bộ phân đoạn đã xác minh. NEXT đo thực tế đổi bộ phân đoạn, version, quyền và chu kỳ đóng mở bản đồ.
- P05/P08 · Lượt đầu Đợt bay PM gặp lỗi transport. Deep link sau đó hiện 21 hồ sơ trong 8 dự án. Nhật ký PM mở được 28 sự kiện trong phạm vi Backend trả `PARTIAL`. NEXT đối chiếu ID và vị trí từng hồ sơ trong các chế độ lịch, đo bộ lọc nhật ký trên hai vai trò. [Benchmark](BENCHMARK.md)
- P08 · `2161bb1` chia sẻ query trang và modal hồ sơ đúng phiên. Ba lượt mở modal mỗi role trên bản gần nhất trước checkpoint có 0 GET profile sau khi trang đã đọc, GET điện thoại giữ 1. NEXT nhân sự, lời mời và quyền đọc khi đổi phiên.

## Trạng thái phục hồi ngày 06/12/2026

### P03 · Dashboard PM package reads (local candidate)

- Bản chưa commit đang tách catalog gói khỏi items và chỉ đọc items của ba gói đang hiển thị. Nút “Xem thêm” mới đọc phần còn lại, đồng thời giữ nguyên các dòng đầu và dùng cùng React Query scope với màn Gói sửa chữa.
- Test unit `tests/proposalReadModel.test.mjs` đạt 7/7. Build Ubuntu và regression toàn repo đạt ở checkpoint này. Ba lượt đối chứng `d01b1d9` qua preview 4419 đạt T3 5.665–6.579 s với 60 GET. Preview candidate 4420 gặp lỗi proxy TLS ở GET WebSession trước khi dashboard mount, nên chưa có A/B hợp lệ để kết luận cải thiện.
- Lỗi candidate được giữ lại trong benchmark. Không coi lượt timeout hoặc HTTP 500 rỗng của Vite proxy là dữ liệu Dashboard đầy đủ.

| Task | Đã thực hiện và kiểm chứng | Còn cần nghiệm thu |
| --- | --- | --- |
| P00 | Kiểm kê 111 entry và 50 nhóm use case, pin đối chứng 916e665. | Gắn runtime từng route, alias và thao tác. |
| P01 | PM Kênh Đông đủ 252 list/facts/state, T14 retry đúng dòng. Sup 156 khớp frame+bbox 5/5 sau `5ddc8c0`. Tracker `ac0aaf7`. | TARGET_NOT_MET 165,73 s đủ facts/state PM. Kiểm decision ghi trên fixture cho phép, media, role và số mẫu. |
| P02 | Chia sẻ summary, project list `dfb4595`, project members `8b099aa`, package và planning `1e52f5b`. | Đo các consumer còn lại, đổi scope, revoke và stale. |
| P03 | Dashboard PM dùng số hạng mục thật. PM 13,10 s tới T3 ở bản cuối. Sup thiếu số liệu trên phạm vi 8 dự án. | TARGET_NOT_MET. Kiểm bootstrap/đăng nhập rồi mở từng route, guards và đổi phiên. |
| P04 | Thành viên, lifecycle, catalog và work-package có đo chi tiết. | Còn đủ dữ liệu bản đồ/phân đoạn, chuyển scope và publish có quyền. |
| P05 | TASK đọc song song thành viên và hình học sau khi xác minh scope. | Lịch/PLAN/dataset, bàn giao sang AI cả hai role và nhiều fixture. |
| P06 | Case đã xác minh dùng cho GET phân loại, giữ lỗi riêng cho Defect. | Ảnh, matching và Case có Defect đọc được. |
| P07 | FIELD history, nguồn Defect/FIELD, thành viên nghiệm thu, ảnh nghĩa vụ `5d5b7b0`. Ngoại tuyến PM/Sup qua hai build, runner `9461412`. | Cần thiết bị có dữ liệu, xung đột, nguồn FIELD đủ quyền, lệnh Normal/Fast Track/acceptance. |
| P08 | Thông báo Sup 5 cặp, danh mục Dự án → Rủi ro Sup 3 cặp. | Profile/nhân sự, nhật ký, retention, nghiên cứu, báo cáo chi tiết. |
| P09 | `58097c7` bỏ hover sai dự án, `e33c763` duy trì độ ưu tiên khi đọc catalog trong query con. | Full/Functional Ready tức thì trên các menu còn lại. |
| P10 | Native Range, decoded frame/bbox, PDF resume `cbae586`, thu hồi Blob URL. | Buffering, GPS và bộ nhớ player/map nhiều chu kỳ, upload trên fixture cho phép. |
| P11 | Build gồm typecheck, 248/248 regression, check viewport streaming đạt ở bản Dashboard. | 36 ca có trạng thái riêng trong ACCEPTANCE, các mục còn mở chưa nghiệm thu. |

Số liệu và các lần timeout có trong [Benchmark](BENCHMARK.md) và [mẫu theo lần chạy](runtime-samples.jsonl). Quyền đọc PM 252 đã xác minh. Quyền ghi fixture vẫn chờ chỉ định.

## Tiến độ các checkpoint trước

| Phase | Trạng thái | Phần đã thực hiện | NEXT |
| --- | --- | --- | --- |
| P00 | IN_PROGRESS | Pin 2 repo, path/index inventory, API graph ban đầu, đọc source đối chứng, 1 lượt AI bị 404 | Hoàn thiện inventory màn hình con và baseline PM/Sup. Dò fixture hiện hành |
| P01-A | TARGET_NOT_MET | Limit 100 xác minh qua Sup. Danh sách đủ 156 trong 5/5 lượt, T2 p50 20,87 → 5,85 s, 16 → 2 GET. Build và 217 regression test đã qua | Đo đủ 252 trong scope PM/Sup được cấp |
| P01-B | IMPLEMENTED_UNVERIFIED | Danh sách đọc tiếp khi video đệm. Trang trùng ID được báo lỗi trước khi cập nhật danh sách. Build (gồm typecheck) và 216 regression test đã qua | Đo T2, thời gian đệm và seek trên fixture hiện hành |
| P01-C | TARGET_NOT_MET | Tải chi tiết cả job, ưu tiên mục đang chọn và mục thấy trên danh sách. Sup 156/156 trong 49,14 s (1 lượt). Build và 218 regression test đã qua | Đo thêm T4, video và PM current decision với fixture được cấp |
| P01-D | IN_PROGRESS | Contract `AiCandidateFactsV1` chứa cả facts và disposition. Dữ liệu page hiện dùng thiếu frame, bbox, sourceVersion và decision. | Xác minh projection thay thế nếu có. Tách vòng đời facts và state, giữ current decision PM và ranh giới Sup. |
| P01-E | PARTIAL | Preview READY đúng source, Range 206 ở cả hai nguồn và ba mediaTime trùng nhau. Thời gian seek dao động giữa hai nguồn. | Kiểm bbox/GPS, auto-pause, playback, đóng/mở và nhánh lỗi. |
| P01-F | IN_PROGRESS | `dcd6e1d` chia sẻ query task/dataset giữa màn khảo sát và thẩm định. Build gồm typecheck và 221 regression test pass. | Đo click PM khi có fixture. Reuse work/list/facts theo phiên bản và xác minh giới hạn prefetch toàn job. |
| P01-G/H | PARTIAL | Build repo đối chứng tại pin Master thành công. Một lượt Sup đọc 50 dòng và gặp 3 HTTP 500 ở facts. | Đo cùng mốc 50/50 và đủ job, kiểm role PM trên fixture được cấp và hoàn thiện T1–T6. |
| P02 | IN_PROGRESS | `675e7d4` dùng chung summary giữa Dashboard Sup, Báo cáo KPI và RiskAnalytics. Benchmark KPI Sup 5/5 mỗi bản. | Đo RiskAnalytics, trạng thái stale và chuyển scope trên runtime. Kiểm kê các reader dùng chung còn lại. |
| P03 | IN_PROGRESS | `cb86a93` đọc song song overview và báo cáo Dashboard Sup. Mốc KPI nghiệm thu p50/p95 giảm từ 7.513/7.800 xuống 6.826/7.290 ms. | Đo Full/Functional Ready, auth và bootstrap khi mở ngay từng route. Dashboard PM cần fixture có dữ liệu. |
| P04 | IN_PROGRESS | `a4272b0` khởi động đọc thành viên và vòng đời sau khi danh mục xác nhận scope. Mốc nhân sự Sup giảm từ 5.720/5.790 xuống 4.024/4.084 ms p50/p95. Build gồm typecheck, 226 regression test và diff check qua. | Đo lifecycle và đổi scope, tiếp tục hình học P04-B/C và khảo sát P05. |
| P05 | AUDITED | Lịch đã đọc song song PLAN/TASK theo project. Chi tiết đọc record có ETag trước khi đọc phạm vi. GET thành viên hiện đứng sau vòng đọc geometry-package. | Đo lượt mở chi tiết TASK Sup rồi đối chiếu việc chạy song song membership với phần hình học. |
| P06 | IN_PROGRESS | `5072c6f` dùng lại Case đã xác minh cho phân loại. | Đo hồ sơ có Defect, ảnh, matching và ca PM. |
| P07 | IN_PROGRESS | `9a1d56a`, `5250204` chồng lấp các lượt đọc FIELD độc lập. | Đo modal có quyền đọc Defect, tiếp tục Normal/Fast Track/nghiệm thu/offline. |
| P08 | AUDITED | Đã đối chiếu query đầu trang Thông báo giữa badge và inbox. | Đo lại scope và tên dự án, kiểm các màn còn lại. |
| P09 | IN_PROGRESS | `cdcebef` giữ GET đang chạy khi tua và chặn cấp mới. | Kiểm hành vi bắt đầu phát, đo các route mở ngay sau đăng nhập. |
| P10 | IN_PROGRESS | P01-E có phép đo nguồn và preview qua native Range. | Kiểm frame/bbox/GPS, bằng chứng ảnh, transfer và bộ nhớ. |
| P11 | IN_PROGRESS | Build và 232 regression test qua ở `5250204`. | Nghiệm thu các ca chưa chạy và benchmark ngang khối lượng. |

P04-B `cfa93db` dùng lại danh mục dự án trong cùng phiên. GET danh mục từ một xuống không ở ba lượt chuyển từ chi tiết dự án sang tim tuyến. Explicit retry vẫn đọc mới. Build gồm typecheck, 226 regression test và diff check qua. NEXT kiểm chuyển scope, 404, publish/version và các mốc bản đồ/phân đoạn của P04-C.

### Checkpoint `efe6ffd`

- P01-D `IMPLEMENTED_UNVERIFIED` cho đọc khiếm khuyết liên kết đồng thời. Hai candidate cùng project, review và Defect giảm từ hai GET Defect xuống một trong test. Hai current decision vẫn đọc độc lập. GET sau khi lượt chung hoàn tất xác minh lại Defect. Build gồm typecheck và 224 regression test qua. Chưa có số đo runtime do thiếu fixture có quyết định liên kết thuộc quyền đọc.
- P02 `AUDITED` đối với summary. Dashboard Sup, Báo cáo và RiskAnalytics gọi cùng contract `reports/summary`. Dashboard truyền filter rỗng và hai màn Báo cáo có filter riêng. Cả ba có thao tác đọc lại. NEXT đo giao cắt Dashboard → Báo cáo và làm chung query theo scope, giữ đọc mới khi refresh.

### Checkpoint `f43ebc8`

- P01-C vẫn `TARGET_NOT_MET`. Probe đủ 20 lượt trên job 156. Giữ cap 4 dựa trên latency của mục ưu tiên và tỷ lệ lỗi. NEXT đo chung state/video khi có fixture phù hợp.
- P01-F vẫn `IN_PROGRESS`. Work và page dùng chung giữa khảo sát và review. Back T2 danh sách p50/p95 giảm 3,408/3,693 s xuống 0,791/1,067 s. Cold còn dao động. Build gồm typecheck và 223 regression test đã qua ở checkpoint code. NEXT đo T3, hover PM và tận dụng facts đúng scope.
- P02 đã bắt đầu kiểm kê nguồn. `projectReportingService.summary` có ba consumer. NEXT đối chiếu project/filter, lý do refresh, invalidation và trace GET trước khi thay đổi. P03–P11 còn mở.
## Checkpoint sau `11fa2c5`

- P02 `bc65740` chuẩn hóa khóa đọc thành viên theo bộ lọc thực sự được gửi. Fast Track dùng chung với chi tiết dự án và các consumer đã dùng query này. Test xác minh gộp in-flight, tách lịch sử Sup và đọc mới chủ động. `IMPLEMENTED_UNVERIFIED` trên trình duyệt.
- P05 `4d9e12c` đọc thành viên song song với dữ liệu hình học sau khi xác minh bản ghi. Mốc chi tiết Sup giảm p50 từ 3.280 xuống 2.486 ms trên ba lượt mỗi bản. Nghiệm thu lịch, plan, dataset và PM còn mở.
- P09 `cdcebef` duy trì GET đang chạy khi tua và hoãn GET nền mới đến khi hết tua. `IMPLEMENTED_UNVERIFIED` cho thời gian seek trên video thật.
- NEXT P06 đối chiếu GET Case của drawer với GET phân loại và bảo toàn thu hồi quyền, kết quả phân loại và lỗi từng Defect. P07 kiểm đường đọc nguồn FIELD của Fast Track và đề xuất Normal. P08–P11 tiếp tục theo Master.

## Checkpoint sau `ebb5bcd`

- P07-A `9a1d56a` đọc lịch sử và bản nộp đã pin song song sau khi xác minh chi tiết nhiệm vụ. Build gồm typecheck, 230 regression test và diff check qua. Probe Chrome Sup trên Ubuntu giảm p50 chuỗi GET từ 2.365 xuống 1.594 ms, 6/6 lượt thành công. P07 vẫn `IN_PROGRESS`. Đường đọc mới đã đo qua HTTP. Còn thiếu mốc modal, nghiệm thu PM và các nhánh Normal, Fast Track, nghiệm thu, ngoại tuyến.
- P06-A `5072c6f` dùng lại Case vừa xác minh trong phiên để đọc Defect liên kết. Build gồm typecheck và 231 regression test đã qua. GET Case giảm 2 xuống 1 trong lượt mở Sup đã đo. `IN_PROGRESS`, cần fixture có Defect, kiểm ảnh, quyết định và quyền theo role.
- NEXT P07 kiểm các nguồn đọc độc lập trong Fast Track/Normal, P08–P10 hoàn thiện dữ liệu route và video, P11 chạy lại nghiệm thu toàn Web. P00–P05 vẫn còn các mốc mở nêu phía trên.

## Checkpoint sau `9edd02c`

- `ea95e39` P01/P10: tái hiện frame đúng bị xóa khi `seeking` đến muộn và khóa timestamp đang chọn qua `seeked`. Kiểm thử callback cũ, chọn nhanh, tiếp tục phát và mục chưa hydrate đạt. Runtime T19 còn mở.
- `76c46fd` P03: Dashboard Sup chỉ tổng hợp số hạng mục khi mọi dự án trong phạm vi có metric đầy đủ, AVAILABLE và không trùng status. Regression 270/270, typecheck, Ubuntu build và diff check đạt. Chưa xác định được đầy đủ chiều dài từ API.
- NEXT: đo video cả hai role với runner đã sửa route PM, hoàn thiện P01 Full Data Ready và transport. P00–P11/T01–T36 còn các ca runtime mở theo ACCEPTANCE. Không có kết luận nghiệm thu toàn V3.

## Runtime follow-up sau `89eb9bd` (06/12/2026)

- P01/P10: runner AI ghi stage và trạng thái DOM/video tại timeout. PM có session 200, route đúng, 0 candidate sau 120 s. `IMPLEMENTED_UNVERIFIED` cho video; tiếp tục kiểm bootstrap/deep link và PM/Sup frame, GPS.
- P03: Runtime Sup đủ catalog 8 dự án, T1 2247 ms. `TARGET_NOT_MET` cho toàn bộ số liệu; sửa runner ghi riêng availability/giá trị của từng project và DOM hiển thị. Lượt kiểm chi tiết bị timeout login.
- P01: kiểm lại contract facts theo detectionId, chứa disposition mutable. Chưa có căn cứ dùng lại toàn response qua route với trạng thái cũ; giữ giải pháp hiện tại. Còn cold/warm/F5/Back/Forward và chọn trong lúc tải.
- P11: regression 270/270, viewport PASS, typecheck, build Ubuntu (24,16 s), diff check PASS. Chưa nghiệm thu toàn bộ P00–P11/T01–T36. NEXT các route đọc độc lập và phép đo runtime còn mở trong ACCEPTANCE.

## P04 — CRS độc lập với lựa chọn hồ sơ tuyến (06/12/2026)

- `useGeometryReadModel` tách effect CRS khỏi draft/readiness. Đổi draft hoặc nhận hồ sơ trình không kích hoạt lại GET CRS. Đổi project, epoch và tải lại chủ động vẫn đọc mới. Regression tái hiện 2 GET CRS trước sửa và 1 GET sau sửa cho cùng project khi đổi draft.
- Typecheck, Ubuntu build (22,13 s), regression 271/271 và `git diff --check` đạt. Runtime Sup đọc catalog đủ 8 dự án, mở tim tuyến hai project có đúng ID và canvas. PM Kênh Đông login 200 và catalog đủ 8, mở project đầu đúng scope nhưng lượt project thứ hai timeout. Còn request đang chạy tại mốc DOM nên T21/T22 giữ `PARTIAL`.
- NEXT P05: lịch, chi tiết khảo sát, PLAN/TASK, dataset và assessment. P04-C còn nghiệm thu đầy đủ phiên bản, phân đoạn, GIS và fixture ghi được phép.

## P05 — Đọc chi tiết phạm vi khảo sát

- Sau khi xác minh PLAN/TASK và ETag, `describeScopes` đọc work-package song song với gói hình học theo pin. Các dải cùng routeVersionId/segmentSetId chia sẻ một GET trong lượt mở. Pin lịch sử và kiểm tra metadata, phân đoạn, lý trình và tên tuyến vẫn áp dụng trước khi hiển thị.
- Typecheck, Ubuntu build (25,94 s), regression 272/272 và `git diff --check` đạt. Runtime Sup có một lượt hiển thị phạm vi trên TASK thật, 809 ms. Loạt A/B sau đó timeout cả hai bản ở các mốc khác nhau. T23 giữ `PARTIAL`. NEXT P06 Hộp thư, ảnh, vị trí và phân loại.


## P06 — Đọc vị trí các phản ánh đã liên kết

- Màn matching của PM đọc tối đa hai nguồn cùng lúc qua contract hiện có. Mỗi kết quả gắn với reportId. Lỗi một nguồn không loại dữ liệu của nguồn khác. Đóng màn hủy các GET đang chạy và ngăn GET còn chờ.
- Typecheck, build Ubuntu (24,90 s), regression 274/274 và diff check đạt. Chrome mở cùng Case thật trên PM Kênh Đông và Sup bằng điều hướng nội bộ, GET Case, báo cáo nguồn, ứng viên tuyến và nội dung ảnh đều trả 200. Chưa xác minh ảnh đã giải mã trong lượt này hoặc fixture nhiều phản ánh ở màn matching. T24 giữ `PARTIAL`. NEXT P07 lịch sử thi công, nghiệm thu và luồng đọc ngoại tuyến.

## P07 — Dùng lại danh sách hạng mục khi mở lượt thi công

- Danh sách và phần lượt thi công dùng chung query hạng mục theo phiên, vai trò, dự án, gói và phiên bản. Giữ đọc lịch sử từng hạng mục khi mở và invalidation sau lệnh.
- Typecheck, Ubuntu build (22,36 s), regression 274/274 và `git diff --check` đạt. Chrome trên PM Kênh Đông và Sup chỉ phát sinh GET history HTTP 200 khi mở cùng gói. T25 giữ `PARTIAL` vì fixture có 0 lượt thi công và các ca ghi còn mở. NEXT P08.

## P08 — Dùng lại danh mục dự án ở RPT-09

- RPT-09 dùng chung reader danh mục dự án với Research và các màn văn phòng. Thao tác Thử lại yêu cầu Backend đọc mới. Reader kiểm phiên và đọc hết cursor.
- Typecheck, Ubuntu build (21,72 s), regression 274/274 và diff check đạt. Sup hiển thị đúng cùng 8 dự án, GET thêm 1 → 0. T30 giữ `PARTIAL`. Ca PM bị gián đoạn ở GET danh mục bản trước và WebSession bản sau. NEXT P02/P09/P10.

## P10 — Dừng lượt đọc của nghĩa vụ cũ

- Đổi hạng mục, dự án hoặc phiên, hay rời màn Gói sửa chữa, hủy lượt GET thuộc phạm vi cũ. Dữ liệu vòng đời gắn với dự án và phiên đã đọc. Giữ cơ chế giải phóng URL ảnh và lượt xuất hồ sơ đang xử lý khi chuyển tab.
- Typecheck, build Ubuntu (22,07 s), regression 276/276, kiểm viewport video và `git diff --check` đạt. Sup đọc sáu dự án thành công, cả sáu chưa có nghĩa vụ nhận chuyển. Hai lượt đọc Sup và WebSession PM gặp lỗi proxy. T20/T25 giữ mở. Tiếp theo kiểm điều hướng theo phiên và runtime AI khi đường đọc ổn định.

## P02/P09 — Ưu tiên danh mục dự án đang được màn hình sử dụng

- Khi một màn dùng `readProjectCatalog` và danh mục đang chờ trong hàng prefetch, chuyển query đúng key sang ưu tiên foreground. Hai consumer nhận cùng response, vẫn đọc mới khi retry và giữ kiểm tra phiên. Prefetch khác vẫn chờ trong lúc video phát.
- Typecheck, Ubuntu build (16,72 s), regression 276/276, kiểm viewport video và diff check đạt. Playwright Sup mở Research rồi RPT-09 thấy cùng 8 dự án. Ca đổi phiên dừng ở CSRF 500 của proxy. T04/T05/T35 vẫn mở theo bảng nghiệm thu.

## P08/P09 — Ưu tiên hồ sơ khi mở modal tài khoản

- Modal PM/Sup dùng lại GET `/profile` đã được prefetch theo đúng key phiên/tài khoản/vai trò. Nếu GET còn chờ vì video hoặc modal, lượt đọc foreground có thể bắt đầu ngay. Regression từ 0 GET khi modal mở lên đúng 1 GET dùng chung cho trang và modal.
- Typecheck, build Ubuntu (23,52 s), regression 277/277 và diff check đạt. Chrome đăng nhập PM và Sup thành công. GET hồ sơ PM và danh mục Dashboard Sup gặp `ECONNRESET` trước TLS. Chưa xác minh được form cuối hoặc KPI Sup trên build này.
- P01/T13 giữ `TARGET_NOT_MET`. Một lượt PM mới hiển thị 100/252 phát hiện và video đạt `readyState=3`, sau đó trang detection kế tiếp và facts gặp reset trước TLS. P00/P11 đã đối chiếu phạm vi diff với `0d5dc23`. Ca runtime theo vai trò, đối chứng cùng khối lượng và các fixture ghi vẫn mở trong ACCEPTANCE.

## P04/P10 — Dừng đọc CRS và phạm vi tuyến cũ

- Effect của Tim tuyến hủy GET CRS và phạm vi tuyến khi đổi dự án, đổi phiên, đọc lại hoặc rời màn. Regression xác nhận đổi draft vẫn giữ lượt đọc CRS của dự án hiện hành.
- TypeScript, build Ubuntu (22,23 s), regression 277/277, kiểm viewport video và diff check đạt. Sup đọc được tim tuyến trên Ubuntu và xác minh hủy cả hai loại GET khi chuyển dự án. PM Kênh Đông xác minh WebSession và danh mục 8 dự án, sau đó timeout ở màn Tim tuyến.

## P05/P09 — Ưu tiên lượt đọc danh sách Đợt bay

- Lượt đọc PLAN/TASK của màn đang mở có thể tiếp tục một GET đang chờ warm-up từ cùng query. Regression tái hiện số GET 0 trước sửa và 1 sau sửa. Hai consumer nhận cùng dữ liệu.
- Typecheck, Ubuntu build (22,41 s), 278/278 regression và diff check đạt. Playwright xác minh đủ 21 ID trên cả PM Kênh Đông và Sup khi vào lịch ngay và quay lại. F5 Sup đạt mốc đối chiếu ID. F5 PM timeout ở bước chờ lịch. T23 giữ PARTIAL. [Benchmark](BENCHMARK.md)

## P06/P07 — Ảnh phản ánh và lịch sử nhiều hạng mục

- P06/T24. Chrome Playwright xác nhận cùng ảnh nguồn trên PM Kênh Đông và Sup có kích thước 1864 × 4032, hiện GPS và bảng thông tin, dùng lại Blob URL trong popup và phóng to 125%. Ca Case có Defect liên kết, matching nhiều nguồn và các lệnh ghi giữ mở.
- P07/T25. Panel lượt thi công đọc tối đa hai lịch sử độc lập đồng thời, giữ thứ tự hạng mục, điều kiện lọc lượt đã thi công, lỗi đọc và tín hiệu hủy. Regression tái hiện một GET bắt đầu trước sửa và hai GET sau sửa. Typecheck, build Ubuntu 22,32 s, regression 279/279 và diff check đạt. Runtime hai role xác nhận đúng gói với một hạng mục và không có lượt thi công.

## P08 — Dùng chung tuyến và phân đoạn giữa Báo cáo và Phân tích rủi ro

- Hai màn dùng chung query geometry theo phiên, dự án, tài khoản và vai trò. Nút Đọc lại yêu cầu lượt đọc mới. Regression tái hiện hai lượt đọc trước sửa và một lượt sau sửa, đồng thời kiểm đọc mới và đổi phiên.
- Typecheck, Ubuntu build 22,70 s, regression 280/280 và diff check đạt. Playwright bản trước đọc tuyến Kênh Đông ở Báo cáo, sau đó mất lượt đọc work-package của Phân tích rủi ro do lỗi proxy trước TLS. Bản sau có một lượt qua login rồi dừng ở danh mục Báo cáo và một lượt dừng ngay ở WebSession. T30 giữ `PARTIAL`. [Benchmark](BENCHMARK.md) · [Blockers](BLOCKERS.md)

## P02/P05 — Đọc hạn bảo hành khi tạo kế hoạch khảo sát

Form dùng nguồn work-package để xác định hạn cấp dự án. Reader kiểm đúng dự án, phạm vi và ngày, đồng thời hủy lượt đọc khi đổi dự án, đổi phiên hoặc đóng form. Typecheck, build Ubuntu 23,30 s, regression 281/281 và diff check đạt. Playwright trên PM Kênh Đông cho cùng giá trị `max` với 9 → 6 GET theo dự án. T23 còn `PARTIAL`. [Benchmark](BENCHMARK.md)

## P05 — Hủy đọc khi rời form tạo khảo sát

`CreateSurvey` truyền `AbortSignal` xuyên suốt project catalog, work-package, geometry, segment-set và operator membership. Khi đổi project, đổi phiên hoặc rời form, effect hủy request cũ, không cập nhật state sau hủy và không bắt đầu đọc tuyến/phân đoạn còn lại. Regression `surveyPlanningDetail.test.mjs` kiểm signal và dừng nhánh đọc sau abort. Playwright chạy lại từ workspace và xác minh hủy khi đổi dự án, rời form hoặc đăng xuất trước khi chuyển sang Sup. Form đọc hạn cấp dự án từ cùng work-package đã xác minh cho tuyến. Typecheck, build Ubuntu 23,43 s, regression 284/284 và diff check đạt. T23 còn PARTIAL. NEXT P06 kiểm Case có Defect liên kết, P07 kiểm fixture hạng mục có lượt thi công và các phần còn mở. [Benchmark](BENCHMARK.md)

## P07 — Dùng lại trang hồ sơ nhận chuyển

Reader xác minh lifecycle trên trang đã nhận và tiếp tục cursor. Regression tái hiện GET lặp và xác nhận 5 → 3 GET, đồng thời dừng khi nghĩa vụ không khớp. Build gồm typecheck đạt trong 23,71 s, regression 286/286 và diff check đạt. Runtime bổ sung cho P05, P06, P07 và P08 đọc dữ liệu thật trên preview local. Các ca T23–T25 vẫn `PARTIAL`. NEXT kiểm các đường đọc FIELD/Normal/Fast Track và nghiệm thu, isolation giữa phiên cùng mutation invalidation trên các scope còn mở. [Acceptance](ACCEPTANCE.md) · [Benchmark](BENCHMARK.md)

## P07 — Hủy lượt đọc chi tiết nghiệm thu

Truyền `AbortSignal` qua các GET chỉ thuộc lượt đọc chi tiết và giữ quyền sở hữu của query thành viên dùng chung. Typecheck, build 10,83 s, regression 287/287 và diff check đạt. Chromium xác minh PM và Sup rời trang khi response gói còn chờ. T26 `PARTIAL` vì còn ca hồ sơ đủ điều kiện và lệnh ghi. [Acceptance](ACCEPTANCE.md)

## P07 — Dùng lại chi tiết Fast Track nhận chuyển

Chi tiết hạng mục đã xác minh được dùng để đối chiếu Crew trong cùng lượt đọc danh sách. Regression ghi nhận 2 → 1 GET chi tiết, xác minh đọc mới ở lượt sau và từ chối Crew khi assignmentId sai. Typecheck, build Ubuntu 25,38 s, regression 288/288 và diff check đạt. Playwright đọc danh sách Fast Track và chi tiết, lịch sử FIELD trên PM/Sup. Nhật ký PM đổi kỳ, mở sự kiện và đổi dự án thành công. T25/T29 còn PARTIAL. NEXT kiểm lại Nhật ký Sup, tiếp tục các ca đọc độc lập và đối chiếu validation các lệnh trên fixture được cấp. [Benchmark](BENCHMARK.md) · [Blockers](BLOCKERS.md)

## P08 — Tái sử dụng lịch sử phân công trong hồ sơ nhân sự

Modal Sup dùng các trang includeHistory đã đọc và xác minh cho lần mở lịch sử đầu tiên. Nếu thiếu trang hoặc chưa đủ phạm vi, tiếp tục đọc theo luồng cũ. Bấm lại trong cùng modal vẫn đọc mới. Typecheck, Ubuntu build 24,53 s, regression 289/289 và diff check đạt. PM xem được 7 nhân sự trong phạm vi. Đối chứng runtime Sup dừng ở lỗi đọc thành viên hoặc WebSession. Nhật ký PM/Sup đã qua ca đổi kỳ, mở sự kiện và đổi dự án ở lượt chạy riêng. NEXT kiểm lại T28 trên kết nối ổn định, rồi kiểm invalidation và các ca còn mở trong Acceptance.

## P02 — Dùng chung lượt đọc sau thay đổi gói sửa chữa

Khi làm mới cache sau lệnh đã xác nhận, query danh sách và query danh mục có thể cùng cần một GET mới. Regression tái hiện 2 → 1 lượt đọc danh mục, vẫn hủy lượt cũ và đối chiếu hạng mục mới. Typecheck, build Ubuntu 23,45 s, regression 290/290 và diff check đạt. Playwright PM/Sup đọc Hộp thư và lịch sử gói trên cùng bản dựng. NEXT kiểm chiều sâu nghiệm thu, khu vực cache khác và fixture T24–T26.

## P07-D · Dùng chung danh sách hạng mục nghiệm thu

Chi tiết và tổng hợp dùng các trang hạng mục từ cùng một lần đọc có kiểm tra phạm vi. Mở lại hoặc đối soát tiếp tục đọc mới. Regression tái hiện hai lượt đọc trang đầu và xác minh bản sửa đọc trang đầu rồi tiếp tục cursor. Typecheck, build Ubuntu 24,98 s, regression 291/291 và kiểm tra diff đạt. PM và Sup mở cùng gói thật và hiển thị bản nộp hiện hành. NEXT T28, các hạng mục chờ xác nhận ở T26 và các ca cache isolation còn mở. [Benchmark](BENCHMARK.md)

## P07/T26 · Dùng lại lịch sử hạng mục và bản nộp hiện hành

Detail và panel dùng cùng kết quả đã kiểm tra phạm vi trong lượt mở. Regression tái hiện GET trùng, xác minh bản nộp cũ dùng đúng taskId, đổi phiên hoặc dự án đọc mới và hủy trước khi khởi tạo. Typecheck, build Ubuntu 26,21 s, regression 292/292 và diff check đạt. PM/Sup đều xác nhận mỗi GET giảm từ hai còn một và “Đọc lại” tiếp tục qua Backend. P08/T28 đã có cặp đo đọc lịch sử Sup từ tám GET bổ sung xuống không. NEXT nghiệm thu modal kết quả sửa chữa T25 và các ca runtime trên fixture chuyên biệt. [Benchmark](BENCHMARK.md)

## T25/T27 — Kết quả thi công và ngoại tuyến

Trên build `8346a9a`, PM và Sup đã mở đúng bản nộp, giải mã ảnh trước/sau và chuyển sang ảnh thứ hai theo yêu cầu. Ca ngắt và kết nối lại đã giữ đúng scope và đối chiếu quyền trên alias. T25/T27 còn `PARTIAL`. NEXT kiểm T24 với ảnh từ nhiều phản ánh và xác minh các ca đọc P08–P10. [Acceptance](ACCEPTANCE.md) · [Benchmark](BENCHMARK.md)

## P08/T29 — Dùng lại lượt đọc tệp lưu trữ

`af174df` chuyển response đã đọc sang form căn cứ và hủy lượt đọc tệp khi rời scope. Form giữ snapshot lúc mở khi đọc lại chi tiết. Typecheck, build Ubuntu 25,27 s và regression 293/293 đạt. PM và Sup đã xem tệp và căn cứ qua hai lượt đọc mỗi vai trò. Bỏ thử nghiệm giới hạn ba GET work-package sau đối chiếu vì danh mục chậm hơn khoảng 0,5 s trong mẫu thành công và chưa chứng minh được giảm lỗi. [Benchmark](BENCHMARK.md) · [Blockers](BLOCKERS.md)

## P06/T24 — Ảnh từng phản ánh

PM/Sup hoàn tất lượt đọc và phóng to ảnh của hai phản ánh. T24 giữ `PARTIAL` vì còn nhánh Defect và ca ghi. NEXT T30–T33, đồng thời kiểm các fixture còn thiếu theo ACCEPTANCE. [Acceptance](ACCEPTANCE.md)

## P08/P10 · Hủy tải hồ sơ xuất khi rời phạm vi

`bb827e2` nối tín hiệu hủy vào hai luồng tải hồ sơ và nhãn huấn luyện. Typecheck, Ubuntu build 23,18 s, 295/295 regression và diff check đạt. Playwright chạy từ workspace với kho TLS hiện có. PM đọc được Research và cùng ID tuyến trên hai màn báo cáo. T30/T31 còn `PARTIAL` do thiếu export còn hạn trong dữ liệu đọc thành công, và có request reset upstream. NEXT kiểm T32 bằng fixture Fast Track đã có kết quả, sau đó tiếp tục T33 và các ca độc lập còn mở. [Acceptance](ACCEPTANCE.md) · [Blockers](BLOCKERS.md)

T32 bổ sung Fast Track bằng dữ liệu thật, gồm PM Back/Forward/F5 và Sup Back/Forward. T33 có kiểm DOM PM hai viewport. Rà phạm vi Git từ `0d5dc23` đến `bb827e2` gồm 83 commit và 117 file. Contract, spec, package/lockfile, client xác thực và auth store không có diff ở mốc này. `vite.config.ts` có Agent keep-alive cho preview Ubuntu với kiểm TLS hiện hành. Còn thiếu rà từng thay đổi theo use case, cặp ảnh T33, F5 Sup và các fixture T31. [Acceptance](ACCEPTANCE.md)

`953eca8` hoàn tất phần FE hủy tải trong Phân tích rủi ro. Typecheck và build 28,17 s đạt, 296/296 regression đạt. T31 cần export còn hạn, T32 bổ sung Sup F5 tại Kênh Đông, T33/T36 có bộ ảnh và năm vòng canvas PM trước/sau. T33/T36 còn các ca Sup, dữ liệu geometry sẵn sàng, modal, player và bộ nhớ media. T13 giữ `TARGET_NOT_MET` ở 34,856 s. NEXT tiếp tục những ca đọc độc lập trong ACCEPTANCE, ưu tiên kiểm trực tiếp geometry và media đúng fixture khi phiên ổn định. Các ca ghi chờ dữ liệu thử được chỉ định. [Acceptance](ACCEPTANCE.md) · [Blockers](BLOCKERS.md)

P04 · `8cf8e10` bổ sung hủy GET hình học đã công bố theo vòng đời Tim tuyến. Test red/green, typecheck, build 25,35 s, 296/296 regression và diff check đạt. Lượt A/B còn `BLOCKED_EXTERNAL` tại WebSession. T22 còn ca phiên bản/phân đoạn/GIS và fixture trình, xác nhận, công bố. T23 đã có ca chuyển phạm vi, response muộn, consumer dùng chung và đổi phiên, còn thiếu cursor phân đoạn thực và fixture ghi. T24–T31 giữ các trạng thái chi tiết trong ACCEPTANCE. NEXT dùng lại runner geometry trên fixture Kênh Đông sau khi WebSession phục hồi, song song với các ca đọc còn thiếu. [Acceptance](ACCEPTANCE.md) · [Blockers](BLOCKERS.md)
