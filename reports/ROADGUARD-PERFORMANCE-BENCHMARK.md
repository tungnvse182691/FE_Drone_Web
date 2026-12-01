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
