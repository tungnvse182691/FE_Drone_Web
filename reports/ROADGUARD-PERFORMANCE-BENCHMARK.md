# ROADGUARD PERFORMANCE BENCHMARK

## 2026-12-02 · AI REAL và danh mục gói Giám sát

- AI REAL dùng fixture 252 phát hiện. Bản `deaebba` hiện 10 phát hiện đầu sau 4,26–4,72 giây và đủ 252 phát hiện sau 72,87–74,95 giây ở 5/5 lượt. Baseline có hai lượt hiện dữ liệu, với mốc 10 phát hiện trung vị 58,12 giây. [Bảng AI và các giới hạn phép đo](ROADGUARD-AI-PERFORMANCE.md).
- Danh mục gói Giám sát trên `ea3fb12` giảm từ 136 xuống 96 GET trong các lượt hiển thị đủ 10 hàng. GET kế hoạch hạng mục giảm từ 40 xuống 0. Mốc dữ liệu hiển thị có trung vị 37,88 → 24,70 giây trong 4/5 lượt sạch mỗi bản. Một lượt baseline có request kế hoạch bị hủy nhưng vẫn hiện hàng. Một lượt bản mới báo timeout của GET hạng mục bắt buộc. Lượt cuối có một lần runner không thấy form đăng nhập và được chạy lại. [Mẫu và lỗi](../artifacts/roadguard-r20-business-ready/samples.jsonl).

### Mốc thẻ dự án trên preview 4220

| Vai trò | Thẻ thật | Cold | F5 | Warm | GET cold/F5/warm đến mốc thẻ |
| --- | --- | --- | --- | --- | --- |
| PM | 4 | 7,38 s | 7,19 s | 6,46 s | 24 / 24 / 22 |
| Giám sát | 9 | 11,98 s | 11,28 s | 25,01 s | 50 / 50 / 48 |

Mỗi ô có một lượt trên `9b9b502`. Lượt warm bấm liên kết trong ứng dụng sau khi đã mở danh mục và tải lại bằng đường Dashboard. GET được đếm đến lúc lấy snapshot sau khi DOM có thẻ khớp tên dự án thật. Ba lượt Giám sát đều nhận `road_geometry_submission_not_found` ở dự án chưa có hồ sơ hình học. Lượt warm Giám sát có một GET gói sửa bị hủy và giao diện hiện cảnh báo thiếu thống kê. Đây là mốc thẻ của bản hiện tại. Còn thiếu cặp baseline và đo chức năng sẵn sàng cùng cấu hình. [JSONL](../artifacts/roadguard-r20-business-ready/samples.jsonl)

### R20 · Đọc song song hồ sơ và thống kê dự án

So sánh `9b9b502` (4220) và source `1fc6264` (4221) trên Chrome 158, 1920×1080, cùng WebSession theo vai trò. Trace Giám sát warm cho thấy chín GET danh sách gói sửa lần lượt bắt đầu từ 8,33 s và kết thúc tại 10,67 s trên baseline. Sau khi cho phép tối đa ba lượt đọc hồ sơ và hai lượt đọc thống kê dự án chạy đồng thời, nhóm GET gói bắt đầu từ 1,91 s và kết thúc tại 8,31 s. Danh mục vẫn đợi đủ hai nhóm trước khi hiển thị bộ thẻ. [Trace](../artifacts/roadguard-r20-business-ready/samples.jsonl)

| Màn và mốc hiển thị | Chế độ | Trước → sau | GET trước → sau |
| --- | --- | --- | --- |
| PM Dự án, đủ 4 thẻ | Cold / F5 / warm | 7,38 → 6,45 s / 7,19 → 6,22 s / 6,46 → 5,83 s | 24 → 24 / 24 → 24 / 22 → 22 |
| Giám sát Dự án, đủ 9 thẻ | Cold / F5 / warm | 11,81 → 9,29 s / 11,28 → 9,48 s / 10,70 → 9,09 s | 50 → 50 / 50 → 50 / 48 → 48 |
| Giám sát Báo cáo, đủ 9 lựa chọn dự án | Cold | 12,82 → 9,95 s, cặp số 1 | 49 → 49 |
| PM Risk, đủ 4 lựa chọn dự án | Cold | 7,28 → 8,00 s và 7,51 → 6,68 s, cặp số 1 và 3 | 24 → 24 ở cả hai cặp |
| PM Nhật ký, 271 hàng `PARTIAL` | Cold | 5,31 → 5,51 s, trung vị 2 cặp | 6–7 → 6 |
| Giám sát Nhật ký, 272 hàng `PARTIAL` | Cold | 5,20 → 5,21 s, trung vị 2 cặp | 6–7 → 6–7 |

Các ô Dự án dùng lượt thăm dò sạch trước khi chạy xen kẽ. Trace có `pair` để truy nguyên từng lượt xen kẽ và giữ cả lỗi. PM Risk có GET bị hủy ở cả hai build trong cặp số 2, sau khoảng 15 s. Giám sát Báo cáo cặp số 2 trùng lúc kiểm PDF trên cùng môi trường và có một GET bị hủy. Hai màn mới đo bộ chọn dự án, KPI và bản đồ sau khi chọn dự án còn thiếu mốc. Nhật ký đã hiển thị sự kiện kèm trạng thái nguồn chưa đầy đủ. Dòng 404 `road_geometry_submission_not_found` là ca thiếu hồ sơ tuyến đã được reader xử lý. Chỉ ghép mẫu đủ số hàng hoặc lựa chọn, cùng trạng thái nghiệp vụ, có thời gian hữu hạn và không có GET bị hủy hay lỗi ngoài ca thiếu hồ sơ đã xác minh. [Mẫu raw](../artifacts/roadguard-r20-business-ready/samples.jsonl)

Đợt xen kẽ sau khi chạy lại đúng phía thiếu hoặc lỗi có 24/24 cặp đủ điều kiện. Mỗi ô có bốn cặp. Cùng mốc đủ 4 thẻ PM hoặc 9 thẻ Giám sát, số đo là trung vị và khoảng quan sát.

| Vai trò và chế độ | Baseline | Sau khi đọc song song | GET | Lượt nhanh hơn |
| --- | --- | --- | --- | --- |
| PM cold | 7,50 s (7,22–7,73) | 6,45 s (6,27–7,30) | 24 → 24 | 4/4 |
| PM F5 | 7,46 s (7,04–8,30) | 6,72 s (6,65–6,78) | 24 → 24 | 4/4 |
| PM warm | 6,77 s (6,31–7,05) | 5,97 s (5,96–6,31) | 22 → 22 | 4/4 |
| Giám sát cold | 11,66 s (11,59–13,76) | 9,91 s (9,68–10,17) | 50 → 50 | 4/4 |
| Giám sát F5 | 11,33 s (11,13–11,55) | 9,54 s (9,40–11,87) | 50 → 50 | 3/4 |
| Giám sát warm | 10,71 s (10,26–10,84) | 9,04 s (8,65–9,82) | 48 → 48 | 4/4 |

Cặp Giám sát F5 số 1 tăng từ 11,40 lên 11,87 s. Giữ raw của các lượt bị hủy, lỗi 500 và lỗi bộ đo. Bảng chọn lượt hợp lệ đầu tiên của mỗi phía trong từng cặp. Warm là chuyển trang từ Dashboard trong cùng phiên có cache trình duyệt. [JSONL](../artifacts/roadguard-r20-business-ready/samples.jsonl) · [Lỗi bộ đo](../artifacts/roadguard-r20-business-ready/runner-errors.jsonl)

Đợt bổ sung lượt 5 giữ cùng cấu hình. Cột thời gian ghi trung vị và khoảng quan sát đến khi hiển thị đủ thẻ dự án. Cột GET đếm từ lúc bắt đầu phép đo đến snapshot sau mốc hiển thị.

| Vai trò và chế độ | Cặp hợp lệ | Baseline | Sau khi đọc song song | GET | Lượt nhanh hơn |
| --- | ---: | ---: | ---: | ---: | ---: |
| PM cold | 5/5 | 7,46 s (7,22–7,73) | 6,52 s (6,27–7,30) | 24 → 24 | 5/5 |
| PM F5 | 5/5 | 7,40 s (7,04–8,30) | 6,69 s (6,65–6,78) | 24 → 24 | 5/5 |
| PM warm | 4/5 | 6,77 s (6,31–7,05) | 5,97 s (5,96–6,31) | 22 → 22 | 4/4 |
| Giám sát cold | 5/5 | 11,64 s (11,49–13,76) | 9,79 s (9,68–10,17) | 50 → 50 | 5/5 |
| Giám sát F5 | 5/5 | 11,40 s (11,13–11,62) | 9,61 s (9,40–11,87) | 50 → 50 | 4/5 |
| Giám sát warm | 4/5 | 10,71 s (10,26–10,84) | 9,04 s (8,65–9,82) | 48 → 48 | 4/4 |

Lượt 5 PM warm thiếu baseline hợp lệ sau một GET hồ sơ hình học bị hủy và một lần runner không tìm thấy form đăng nhập. Lượt 5 Giám sát warm thiếu current hợp lệ sau hai lần có GET bị hủy và cảnh báo thống kê thiếu. [Mẫu và lỗi](../artifacts/roadguard-r20-business-ready/samples.jsonl) · [Log runner](../artifacts/roadguard-r20-business-ready/runner-errors.jsonl)

## UI-0

- Server/profile: Vite Ubuntu profile at localhost:3000, proxy target is the configured RoadGuard server.
- Authenticated PM/Supervisor samples: BLOCKED_ENV with the available browser session.
- Existing prior measurements remain historical evidence and are not reused as this baseline.
- Production build completed. Vite reports chunks above 500 kB. This is recorded for PERF-0 and is not changed by UI-1.
- No performance claim is made from the UI-1 build alone.

## UI-1 gate

- Functional Ready comparison: pending authenticated role samples.
- Critical GET, bundle, CLS, long tasks and peak heap: pending focused runtime measurement.

## UI-1 checkpoint

- Shared token and shell changes are pushed separately.
- Build still reports large chunks over 500 kB. This remains a PERF-0 observation.
- Functional Ready, critical GET, bundle, CLS, long tasks and peak heap comparison for authenticated PM/Supervisor remain pending.

## UI-2A checkpoint

- No performance claim is made from calendar rendering.
- Affected route requires authenticated runtime measurement for Functional Ready, critical GET, render and heap.

## Backend revalidation 610d9f5

- PM/Supervisor authenticated runtime is available.
- Telemetry server response and notification metadata are healthy. The prior telemetry auth blocker is RESOLVED_VERIFIED.
- Occurrence version benchmark is blocked by missing occurrences in the selected fixture.

## PERF-1

- Survey project catalog reads are scoped by session actor and role with a short freshness window. Runtime request counts still include a second catalog read when the auth epoch changes during bootstrap. This is retained as a separate revalidation path rather than treated as a duplicate within one stable session.

## V2 queue status

- R00 runtime authenticated checks are available on BE revision 610d9f5.
- R01/R02/R03 require authenticated visual and performance samples before PASS.
- PERF-1 shows scoped catalog dedupe for stable session reads. A second catalog request can occur when authEpoch changes during bootstrap. This remains a measured partial result.
- Full benchmark has not run.

## R04/R05 benchmark

- No performance commit was justified from current source audit. Existing project/alignment reads require dedicated baseline and multi-sample measurement.
- At this checkpoint the source review was complete and the authenticated runtime benchmark was pending.

## R06

- UI workspace layout changed in commit ddaac19 and is pushed.
- PERF-2A: BLOCKED_BE. Current list DTO does not expose all fields needed to render bbox/frame/timestamp, so removing candidate reads would lose required data. Required BE evidence is a list projection with bbox/frame/timestamp and source identity, or an approved summary contract.

## R07 benchmark

- No additional read/perf optimization was justified by source audit. Intake list, matching and mutation flows retain existing service/guard behavior.
- Runtime benchmark and visual screenshot matrix remain pending.

## R08 benchmark

- No separate performance optimization justified from this presentation-only change. FIELD readers retain scoped pagination/abort behavior.
- Runtime benchmark remains pending.

## R17–R18 production preview trên cùng Backend Ubuntu

| Nhóm và mốc | Vai trò | Trước, trung vị (khoảng), ms | Sau, trung vị (khoảng), ms | Số mẫu đủ mốc trước/sau |
| --- | --- | ---: | ---: | ---: |
| R17 — GET bộ phân đoạn cuối kết thúc | PM | 6.773 (6.204–8.551) | 6.219 (5.895–7.046) | 5/5 và 5/5 |
| R17 — GET bộ phân đoạn cuối kết thúc | Giám sát | 6.265 (6.123–8.325) | 5.712 (5.224–6.350) | 5/5 và 5/5 |
| R18 — bộ chọn bộ dữ liệu có mục thật | PM | 13.490 (12.112–13.792) | 6.761 (6.349–7.209) | 5/5 và 4/5 |
| R18 — bộ chọn bộ dữ liệu có mục thật | Giám sát | 12.132 (11.604–13.072) | 6.709 (6.486–7.117) | 5/5 và 4/5 |

Đo xen kẽ bằng Chrome trên các bản production Ubuntu, cùng tài khoản và dự án theo từng vai trò. R17 dùng cổng 4186 và 4187. R18 dùng 4187 và 4188. Revision Backend 610d9f5 theo bàn giao, chưa có header xác minh revision runtime cho lần đo này. Phép đo dùng điều hướng tài liệu, cache trình duyệt theo mặc định, chưa tách cold/F5/warm. R17 giữ 9 GET ở hai vai trò. R18 có 18 GET ở PM và 14 GET ở Giám sát trong mẫu hoàn tất. Hai mẫu R18 sau sửa không quan sát được mốc trong cửa sổ đo và vẫn nằm trong CSV. Chưa đo hiệu năng ghi, export, heap hoặc CLS trong nhóm này.

Dữ liệu gốc trong ROADGUARD-R17-SAMPLES.csv và ROADGUARD-R18-SAMPLES.csv. Nhãn PASS_NO_PERF_CHANGE từng ghi ở R04/R05 được rút lại cho đến khi đo đối chứng runtime.

## R02 / R19 / R20 continuation

| Nhóm | Vai trò | Mẫu | Kết quả trước | Kết quả sau | Kết luận |
| --- | --- | ---: | --- | --- | --- |
| R02 survey list/calendar | PM | 5 + 5 | 3.326–3.941 ms đến dữ liệu chính trên preview cũ | 3.326–3.743 ms trên preview mới | Không dùng làm cải thiện hiệu năng vì bản build/server và cache không tách được hoàn toàn. Functional Ready đạt 5/5, 9 GET, 0 lỗi. |
| R02 survey list/calendar | Giám sát | 5 + 5 | 4.387–6.198 ms | 4.432–5.045 ms | Không dùng làm cải thiện hiệu năng. Functional Ready đạt 5/5, 15 GET, 0 lỗi. |
| R19 PM dashboard project scope | PM | 3 + 3 | 3 `/projects` GET, 4 nhóm endpoint trùng | 2 `/projects` GET, 2–3 nhóm endpoint trùng | Có giảm request catalog trực tiếp. Chưa khẳng định tổng dashboard tối ưu vì các panel độc lập vẫn đọc dữ liệu theo dự án. |

R02 đo trên preview production Ubuntu `4188`/`4190`, R19 đo `4188`/`4191`, cùng phiên Web và Backend đã cấu hình. Các mốc `ms` là `responseEnd` của nhóm GET sau cửa sổ chờ, không phải TTFB hay thời gian render. Không có thao tác ghi. R20 route smoke 28/28 không thay thế full benchmark.

## R03 và R04

| Mốc | Vai trò | Trước | Sau | Mẫu hợp lệ |
| --- | --- | --- | --- | --- |
| R03 Dashboard hiển thị bốn KPI | PM | 3 GET danh mục | 2 GET danh mục | 1/5 trước và 3/5 sau đạt mốc trong cửa sổ quan sát khoảng 27 giây. Một lượt sau có HTTP 500 khi đọc dữ liệu phụ. |
| R04 mở được hồ sơ Đường số 2 | PM | 10.694 ms (10.373–12.716), 13 GET | 8.378 ms (8.112–9.047), 11 GET | 5/5 mỗi bản |
| R04 mở được hồ sơ Đường số 2 | Giám sát | 9.880 ms (8.913–13.329), 14–15 GET | 8.627 ms (7.749–8.933), 12 GET | 5/5 mỗi bản |

Chrome dùng hai bản Vite production Ubuntu ở cổng 4190/4192 cho R03 và 4194/4193 cho R04. Hai bản R04 cùng bố cục để đo riêng việc bỏ GET phân đoạn. Mốc R04 được ghi khi tên hồ sơ xuất hiện. Các cột phụ có thể tiếp tục tải sau mốc. Bộ phân đoạn giảm từ hai GET xuống 0 ở cả hai vai trò. Bộ ảnh trước và sau được lưu ngoài Git. Phép đối chiếu cả UI lẫn hiệu năng PM ở cổng 4192/4193 cũng nằm trong CSV. Loạt đó bỏ hai GET nhưng trung vị dao động từ 11.661 tới 12.989 ms.

CSV lưu toàn bộ mẫu, gồm các lượt chưa đạt mốc. R03 thiếu căn cứ xác nhận tốc độ cải thiện và cần truy nguyên request HTTP 500. R04 còn thiếu phép đo cold/F5/warm riêng, số đo thiết bị hẹp, upload, download, heap và render.

## R05 — Bản đồ và bộ phân đoạn công bố

Mốc đo là canvas đã mount và bộ chọn hiển thị bộ phân đoạn đã công bố của Đường số 2. Hai bản production Ubuntu 4195 và 4196 dùng cùng bố cục. Kết quả theo vai trò nằm trong `ROADGUARD-ALIGNMENT-SAMPLES.csv`.

| Vai trò | Trước | Sau | GET tại mốc trước / sau |
| --- | --- | --- | --- |
| PM | 9.519 ms, 4/5 lượt đạt mốc | 7.947 ms, 5/5 | 22–23 / 17–18 |
| Giám sát | 8.177 ms, 5/5 lượt đạt mốc | 7.763 ms, 5/5 | 22 / 17 |

Lượt PM trước chưa tới mốc trong 23 giây và lượt Giám sát sau có HTTP 500 vẫn nằm trong CSV. Mốc chưa bao phủ thời gian render từng lớp, CLS và heap. Các bước lưu và công bố chưa chạy.

## R07 — Hộp thư tiếp nhận

Chrome PM trên hai bản production Ubuntu 4196 và 4197. Mỗi bản có năm mẫu đạt mốc danh sách hoàn tất. Trung vị 14.016 → 13.195 ms và GET 34 → 33. Số GET Case và phản ánh giữ lần lượt 3 và 27. Hai build khác cả layout và việc tái sử dụng danh mục. CSV `ROADGUARD-CASE-INTAKE-SAMPLES.csv` lưu các mẫu PM. Giám sát có WebSession 200 nhưng lần đo tự động chưa đạt mốc, nên chưa có số so sánh.

## R08 — FIELD

PM, production Ubuntu. Bố cục 4197 → 4198, năm lượt mỗi bản. Trung vị tới hàng nhiệm vụ thật đầu tiên 6.235 → 6.471 ms, sáu GET và 20 hàng ở mọi lượt. Chưa có bằng chứng cải thiện thời gian do bố cục.

Thử nghiệm riêng trên Đường số 2, 4198 → 4199, năm lượt mỗi bản. Mở danh sách 8 → 7 GET và trung vị 5.717 → 5.424 ms. Mở form, ô chọn đội tăng 58 → 3.356 ms, giữ số lựa chọn và GET thành viên xảy ra khi mở. Chênh lệch làm chậm thao tác nên thử nghiệm đã được hoàn nguyên. [Mẫu đo](ROADGUARD-FIELD-SAMPLES.csv).

## R09 — Điều phối ngoại tuyến

PM, production Ubuntu 4198 → 4200, năm lượt mỗi bản. Chọn hai thiết bị cách nhau khoảng 90 ms. Trước sửa có chín HTTP 200 hoàn tất. Sau sửa có năm HTTP 200 và năm request bị hủy ở trình duyệt. Trung vị chờ sau khi bắt đầu chọn là 1.085 → 1.086 ms. Chưa đo hiệu quả phía Backend hoặc phiên Giám sát. [Mẫu đo](ROADGUARD-OFFLINE-SAMPLES.csv).

## R10 — Gói sửa chữa

Chrome PM, cùng dự án và bố cục trên hai bản production Ubuntu 4200 và 4201. Năm lượt mỗi bản, trung vị tới khi bảng hết tải là 28.688 → 21.550 ms. Khoảng quan sát 22.355–34.691 ms trước và 18.397–22.058 ms sau. Mỗi lượt giữ 70 GET. Ở bản sau, 20/20 cặp GET danh sách hạng mục và kế hoạch của gói có thời gian chồng nhau, so với 0/20 ở bản trước. Một lượt ở bản UI 4202 gặp timeout 15 giây và tải được khi thử lại. Lượt này nằm ngoài phép đo hiệu năng 4200/4201. [Mẫu đo](ROADGUARD-REPAIR-PACKAGE-SAMPLES.csv).

## R11 — Phân công đội thi công

Năm lượt Chrome PM trên mỗi bản production Ubuntu 4202 và 4203. Trung vị tới khi bộ chọn hạng mục kết thúc tải là 23.072 → 11.074 ms. Khoảng trước 22.151–23.766 ms, sau 10.614–11.527 ms. Cả hai bản có 26 GET, trong đó 20 GET danh sách hạng mục. Mẫu trả về bộ chọn rỗng. Thời gian giao hoặc đọc nguồn của hạng mục chưa được đo. [Mẫu đo](ROADGUARD-ASSIGN-CREW-SAMPLES.csv).

## R12 — Danh mục nghiệm thu

Chrome PM, bản Ubuntu 4204 → 4205. Mốc đo là nút xem kết quả đầu tiên của danh mục. Trung vị các lượt đạt mốc là 25.033 → 11.744 ms. 5/5 lượt trước và 4/5 lượt sau đạt mốc. Lượt còn lại sau sửa đã quan sát 26 GET, chưa có kết quả hiển thị trong 53.059 ms. Giữ mẫu này trong CSV. Ở các lượt hoàn tất, cả hai bản dùng 26 GET, 20 lượt đọc danh sách hạng mục, và hiện năm nút xem kết quả. [Mẫu đo](ROADGUARD-ACCEPTANCE-SAMPLES.csv).

## R13 — Hồ sơ tài khoản

Chrome PM, bản production Ubuntu 4205 → 4207, năm lượt xen kẽ mỗi bản. Mốc đo có GET profile 200, thông tin tài khoản và đơn vị công tác. Trung vị 4.869 → 3.798 ms. Các lượt giảm từ sáu xuống năm GET, danh mục dự án từ hai xuống một GET. [Mẫu đo](ROADGUARD-PROFILE-SAMPLES.csv).

## R14 — Nhân sự và phân quyền

Chrome Giám sát, bản production Ubuntu 4207 → 4208, năm lượt mỗi bản. Trung vị khi danh sách đủ 15 hàng là 3.776 → 3.919 ms. Mỗi lượt có 12 GET. Thử mở chi tiết một lần mỗi bản và thấy thông tin liên hệ cùng phân công. Số đo chỉ đủ để giữ cơ chế đọc hiện có. [Mẫu đo](ROADGUARD-PERSONNEL-SAMPLES.csv).

## R15 — Trung tâm thông báo

Chrome PM trên Ubuntu production 4208 và 4210. Mỗi bản có năm lượt với 30 thông báo và GET yêu cầu tiếp nhận đã kết thúc. Trung vị 3.311 → 2.891 ms, khoảng trước 3.089–4.832 ms và sau 2.796–3.248 ms. Mỗi lượt giảm từ hai xuống một GET danh mục dự án và từ năm xuống bốn GET tổng. [Mẫu đo](ROADGUARD-NOTIFICATION-SAMPLES.csv).

## R16 — Lưu trữ hồ sơ

Chrome dùng production Ubuntu 4210 và 4211, năm lượt mỗi vai trò ở mỗi bản. Mốc đo là các hồ sơ và hạn bảo hành đã hiện trong danh sách. PM thấy ba hồ sơ ở cả hai bản, trung vị 3.388 → 3.675 ms và GET 7 → 5–6. GET danh mục loại khiếm khuyết giảm từ một xuống 0 trên tab mặc định. Giám sát thấy bảy hồ sơ, trung vị 4.473 → 4.218 ms với 10 GET mỗi lượt. Các mẫu này chứng minh lượt GET danh mục được chuyển sang tab tương ứng. Độ trễ vẫn dao động. [Mẫu PM](ROADGUARD-RETENTION-SAMPLES.csv), [mẫu Giám sát](ROADGUARD-SUP-RETENTION-SAMPLES.csv).

## R20 — ghép log và đo bổ sung

[Bảng 40 màn/vai trò](ROADGUARD-R20-NAVIGATION.md), [CSV 76 cặp có dòng nguồn](ROADGUARD-R20-PAIRS.csv), [phân tích và giới hạn](ROADGUARD-R20-FINDINGS.md). Giữ 246 dòng raw; 38/40 nhóm đủ hai cặp điều hướng không có lỗi được ghi nhận. 25 nhóm có trung vị API-end thấp hơn, 13 cao hơn; không suy thành thời gian dữ liệu chính hiển thị hoặc PASS. Sup Projects có 404, Sup Proposals timeout nên chưa có cặp đủ điều kiện. Build hiện tại 4214 khớp byte với build mới từ b9b6f00; loại current 4212 cũ.

RPT-09 PM giảm 10→6 qua hai cặp R20, bổ trợ kết quả năm cặp theo bàn giao phiên trước; không dựng thêm mẫu chưa có raw. R16/R17 dùng lại CSV đã có. Chỉ đo lại ca thiếu, lỗi công cụ hoặc mẫu Acceptance 50 resource bất thường (đo lại đạt 130). Các lượt truy nguyên riêng cho Dashboard/AI inbox/Audit được giữ ngoài bảng chính: có request bị hủy sau 15 giây, chưa xác định được nguyên nhân Backend/network/client, không sửa dịch vụ theo phỏng đoán.

TTFB, request-start delay, transfer bytes, CLS, long tasks và heap snapshot có trong checkpoint JSON theo từng nhóm; không coi request-start delay là toàn bộ Queueing/Stalled, bytes là bundle size hay snapshot là peak heap. Cold/F5/warm, business-ready và render commit chưa đủ bằng chứng.

### R17/R20 · KPI và phân đoạn DS2 sau khi chọn dự án

Chrome production Ubuntu, `9b9b502` (4220) → `1bb19f0` (4223), một cặp mỗi vai trò. Thời gian tính từ khi đổi bộ chọn sang DS2. Mỗi lượt hiện 14 KPI, khớp số thẻ đối chiếu với DTO summary, và sáu hàng phân đoạn có nút định vị.

| Màn | KPI hiển thị | Canvas hiện | Bảng phân đoạn hiện | GET sau chọn |
| --- | --- | --- | --- | --- |
| PM Phân tích rủi ro | 1,48 → 1,25 s | 2,88 → 2,75 s | 2,88 → 2,73 s | 11 → 11 |
| Giám sát Báo cáo | 1,21 → 1,32 s | 3,19 → 2,86 s | 3,19 → 2,86 s | 10 → 10 |

Cặp PM hoàn tất các lượt đọc quan sát. Hai lượt Giám sát báo 403 ở danh mục export, và baseline có một GET hình học bị hủy trước khi chọn DS2. Kết quả Giám sát đo các mốc KPI/bảng quan sát được và còn thiếu ca nghiệp vụ hoàn chỉnh. Canvas chỉ xác nhận phần tử bản đồ hiển thị. [JSONL](../artifacts/roadguard-r20-business-ready/samples.jsonl) · [Chi tiết lỗi](ROADGUARD-BLOCKERS.md)

### R15/R20 · Trung tâm thông báo

Một cặp cold mỗi vai trò, 4220 → 4223. PM hiện 30 thông báo ở 2,150 → 2,107 s và 4 → 4 GET. Bộ lọc và nút xem chi tiết bật ở 2,151 → 2,107 s. Giám sát hiện trạng thái rỗng ở 1,713 → 1,697 s với 6 → 5 GET ghi đến mốc. Trong lượt baseline, hai GET thông báo bắt đầu trước mốc rỗng. Chênh lệch cần đo lặp. Mốc này chưa bao phủ panel phân công hoặc hành động ghi. [JSONL](../artifacts/roadguard-r20-business-ready/samples.jsonl)

### R03/R20 · Dashboard

Một cặp cold mỗi vai trò, 4220 → 4223. Dashboard PM hiện bốn KPI số sau 12,54 → 13,10 s với 71 → 71 GET. Dashboard Giám sát hiện ba KPI số sau 2,85 → 2,87 s với 10 → 11 GET, khi mốc mới ghi nhận một phần KPI. Cả hai cặp có thời điểm hiển thị muộn hơn. Cần đo lặp và kiểm các mốc đầy đủ của Dashboard Giám sát để xác định hồi quy. [Mẫu dashboard theo vai trò](../artifacts/roadguard-r20-business-ready/samples.jsonl)

### R17 · Vẽ và định vị phân đoạn

Một cặp cold PM ở dự án mã 12, 4223 (`1bb19f0`) → 4225 (`24de510`). Hai bản hiện tám KPI khớp DTO và sáu hàng có nút định vị, 9 GET sau khi chọn dự án. Trước sửa, hai lớp tồn tại nhưng camera đứng ở zoom 1 và truy vấn lớp trên canvas trả 0 feature trong 15 giây. Sau sửa, camera tự căn khung. MapLibre tìm thấy tim tuyến và sáu phân đoạn sau 2,99 giây kể từ lúc chọn dự án.

Khi bấm **Xem đoạn**, thời gian đến lớp tô sáng hiện là 278 → 56 ms. Hai nguồn GeoJSON ghi tổng cộng 4 → 0 lần `setData`. Cả hai lượt kết thúc ở zoom 16. Các số trên thuộc một cặp của một dự án. DS2 có sáu đoạn metric với SRID 0 và thiếu WGS84, nên dùng mã 12 với SRID 32648 để đo thao tác này. [Cặp runtime](../artifacts/roadguard-r20-business-ready/samples.jsonl) · [Kiểm kê hình học](../artifacts/roadguard-r20-business-ready/gis-fixture-inventory.jsonl)

### R20 · Giám sát Proposals sau `4ab63b0`

`readProposalPackages` hiện đọc catalog gói của tối đa ba dự án đồng thời, xác thực phiên trước khi ghép phần chi tiết và vẫn trả theo thứ tự đầu vào. Ba cặp bổ sung trên Chrome/WebSession ghi 10 dòng khi hoàn tất. Chỉ cặp 2 có đủ baseline/current sạch.

| Cặp | Baseline | Current | GET | GET kế hoạch hạng mục | Trạng thái |
| --- | ---: | ---: | ---: | ---: | --- |
| `r20-proposal-catalog-2` | 27,98 s | 21,92 s | 102 → 103 | 0 → 0 | Đủ mốc, một cặp |

Baseline cặp 1 bị hủy ở GET members sau 42,05 s và current bị `ERR_CONNECTION_REFUSED`. Baseline cặp 3 bị hủy ở GET road-coverage và current hoàn tất 23,56 s. Các lượt lỗi được giữ trong JSONL, không dùng để ghép trung vị hay kết luận hồi quy. Cặp `r20-sup-proposals-clean-1` sau đó đã hoàn tất sạch trên 4225/4226 cùng cấu hình `document`. Hai bản hiện 10 dòng thật, 102 → 102 GET, 0 → 0 GET kế hoạch hạng mục, không HTTP error, timeout hoặc request failure. Mốc dữ liệu chính giảm 27,187 → 22,236 ms, khoảng 18,2%. [Mẫu](../artifacts/roadguard-r20-business-ready/samples.jsonl)

### R20 · Giám sát Projects mốc dữ liệu chính

- Cặp `r20-sup-projects-catalog-1` trên 4225/4226 hiện 9 thẻ dự án. Mốc đến danh sách là 10,22 → 9,85 s, với 50 → 50 GET.
- Cả hai lượt nhận `404 road_geometry_submission_not_found` cho một dự án, có correlation và không có alert/request failure. Đây là trạng thái hồ sơ hình học thiếu mà reader đã quy định là rỗng, không phải lỗi đo. Cặp này được giữ riêng, không gộp với các mẫu có lỗi khác.


### R20 · Dashboard KPI cặp sạch sau khi đo lại

- Cặp `r20-pm-dashboard-clean-1` trên 4225/4226 hiện đủ 4 KPI ở cả hai bản, 13.471 → 13.009 ms, 71 → 71 GET. Không có HTTP error, timeout hoặc request failure.
- Cặp `r20-sup-dashboard-clean-1` hiện đủ 3 KPI ở cả hai bản, 2.961 → 2.872 ms, 10 → 10 GET. Không có HTTP error, timeout hoặc request failure.
- Đây là mốc hiển thị KPI thật trong một cặp cho mỗi vai trò. Số GET không đổi và R20 tổng thể vẫn `IMPLEMENTED_UNVERIFIED` vì còn thiếu các route, mốc Functional Ready và ca fixture-dependent.


### R20 · Notifications cặp sạch

- PM `r20-pm-notifications-clean-1` hiện 30 thông báo ở 2.268 → 2.228 ms, 3 → 4 GET. Hai lượt không có HTTP error, timeout hoặc request failure.
- Giám sát `r20-sup-notifications-clean-1` hiện trạng thái rỗng ở 1.656 → 1.764 ms, 6 → 6 GET. Hai lượt không có HTTP error, timeout hoặc request failure. Mốc này phân biệt rỗng thật với thiếu dữ liệu, không suy thành lỗi.

### R20 · Audit trail, Risk Analytics và Reports bổ sung

Cặp `r20-sup-audit-trail-clean-1` hiện 272 dòng lịch sử ở 5.614 → 5.655 ms với 6 → 6 GET, trạng thái `partial` do nguồn lịch sử có giới hạn. Cặp `r20-pm-audit-trail-clean-1` hiện 271 dòng ở 5.504 → 5.450 ms với 6 → 7 GET, cũng giữ trạng thái `partial`. Cả bốn lượt không có HTTP error, timeout hoặc request failure.

Cặp `r20-pm-risk-analytics-clean-1` chọn DS2 và hiện 14 KPI, 6 hàng phân đoạn, canvas bản đồ và 4 lựa chọn dự án. Mốc dữ liệu chính là 7.083 → 7.684 ms với 35 → 35 GET. Sau khi đổi dự án, 14 KPI khớp số thẻ máy chủ ở 1.474 → 1.370 ms, canvas và bảng phân đoạn hiện ở 2.888 → 2.944 ms, và nhóm sau chọn dùng 11 GET ở cả hai bản. Không có HTTP error, timeout hoặc request failure.

Cặp `r20-sup-reports-clean-1` hiện 9 lựa chọn dự án và 14 KPI cùng 6 hàng phân đoạn sau khi chọn DS2. Mốc dữ liệu chính là 10.899 → 9.971 ms với 59 → 59 GET. Cả hai bản đều ghi 404 `road_geometry_submission_not_found` cho hồ sơ hình học rỗng và 403 `access_forbidden` cho danh mục export, với correlation riêng trong JSONL. Reader hiện xử lý 404 theo trạng thái rỗng và giữ thông báo từ chối export. Vì vậy cặp này là bằng chứng dữ liệu quan sát được kèm blocker quyền Backend, chưa phải cặp sạch. [Raw](../artifacts/roadguard-r20-business-ready/samples.jsonl)

### R20 · F5 bổ sung cho Risk Analytics và Reports

Cặp F5 `r20-pm-risk-analytics-f5-1` tiếp tục chọn DS2 với 14 KPI và 6 phân đoạn. Mốc dữ liệu chính là 6.749 → 7.143 ms, 35 → 35 GET, không lỗi hoặc timeout. Sau chọn, 14 KPI hiện ở 1.495 → 1.232 ms và canvas/bảng phân đoạn ở 2.897 → 2.848 ms, 11 GET mỗi bản.

Cặp F5 `r20-sup-reports-f5-1` hiện 9 lựa chọn dự án và 14 KPI cùng 6 phân đoạn ở 10.124 → 24.100 ms với 59 → 59 GET. Cả hai bản vẫn có 404 `road_geometry_submission_not_found` và 403 `access_forbidden`. Current còn một GET `primary-project-manager` bị hủy, nên cặp này chỉ là bằng chứng F5 có cảnh báo, không phải cặp sạch. [Raw](../artifacts/roadguard-r20-business-ready/samples.jsonl)

### R20 · Supervisor Projects và Proposals bổ sung

- `projects` hiện 9 thẻ thật ở 24.559 → 12.329 ms với 49 → 50 GET. Baseline có 404 `road_geometry_submission_not_found`, một GET `work-package` bị hủy và cảnh báo một phần. Current giữ 404 hình học rỗng nhưng không có request failure. Không ghép cặp sạch.
- `proposals` hiện 10 dòng thật ở 48.855 → 38.427 ms với 145 → 144 GET và 42 → 42 GET kế hoạch hạng mục. Cả hai bản không có HTTP error, timeout hoặc request failure.

[Raw business-ready rows](../artifacts/roadguard-r20-business-ready/samples.jsonl)
