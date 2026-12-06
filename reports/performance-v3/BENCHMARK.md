# Benchmark

## P03/P09 · Ưu tiên Gói sửa chữa sau Dashboard PM tại `dbf15ab`

Cùng preview HTTPS 4420, Chrome, pool 8/4, PM Kênh Đông và fingerprint phạm vi 8 dự án. KPI `[7,0,4,8]` và bảng 8 gói được xác minh trên cả ba lượt hợp lệ.

| Build | T2 (ms) | T3 (ms) | GET trước T2 | Đích sau click (ms) | Login → đích (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| dbf15ab (lượt riêng) | 5065 | 5137 | 55 | 1898 | 7035 |
| 9fd9b22 (A) | 5153 | 5243 | 55 | 2714 | 7957 |
| dbf15ab (B) | 4673 | 4733 | 55 | 1997 | 6730 |

Cặp A/B giảm 717 ms ở đích và 1227 ms trên toàn luồng. GET tại mốc mount đích 61 → 58, tại cuối cửa sổ đo 84 → 78. Hai mẫu ứng viên có p50 T2 4869 ms và p50 đích 1947,5 ms. Cỡ mẫu chưa đủ p95. Hai lượt trước bị loại vì preview chạy trong sandbox gặp EACCES và runner lấy nhầm cột email. Sau sửa môi trường và cột tài khoản, ba lượt trên hoàn tất. Trace `artifacts/v3-paired-dashboard-runtime.jsonl`.

## P01 · PM 252 tại `dbf15ab`

Một lượt deep link cold hoàn tất dòng đầu 1803 ms, danh sách đầy đủ 3147 ms, Full Data Ready 34856 ms. 252/252 phát hiện gồm 245 chờ duyệt, 5 đã xác minh, 2 báo sai. 3 GET danh sách, 252 GET facts và 7 GET current decision cùng HTTP 200. Ba lượt chọn giữa/đầu/cuối đạt 106/105/157 ms tới DOM, 0 GET facts/current decision thêm. TransferSize API 602689 byte. Full Data Ready vẫn `TARGET_NOT_MET`. Trace `%TEMP%/roadguard-v3-pm-252-singlepreview.jsonl`.

Lượt Playwright độc lập đọc và xác minh 252/252 facts, mốc settle 48628 ms. Khung video giải mã khớp timestamp 4/5 lần chọn, 7617/2402/2097/124 ms. Một lần không quan sát được khung trong timeout. Runner chưa xác nhận overlay hoặc T4 ở cả 5 lượt, nên T19 vẫn chưa nghiệm thu. 0 GET facts hoặc decisions thêm khi chọn. Trace `artifacts/v3-ai-pm-verified.jsonl`.

## P03 · Dashboard Supervisor tại `dbf15ab`

Lượt Playwright cùng preview 4420: login response 689 ms, T1 1810 ms. Catalog, dự án hoạt động, bảo hành, khiếm khuyết đang mở, hoạt động gần đây và bảng hạng mục có phản hồi. Thiếu điều kiện tổng chiều dài đầy đủ và nguồn có chỉ số `repairItemsByStatus` không khả dụng. Runner kết thúc `incomplete-scope-or-overview`, T2/T3 chưa xác định. Trace `artifacts/v3-paired-dashboard-sup-runtime.jsonl`.

## P03 · A/B theo cùng HTTPS origin tại `9fd9b22`

Chrome 158, PM Kênh Đông, viewport 1920×1080, HTTP cache tắt. Cùng preview 4420, pool 8/4, chứng chỉ TLS được xác minh, cùng fingerprint phạm vi `bc758b987620ad8a` (8 dự án), luân phiên A/B/B/A. Mỗi lượt đăng nhập mới. T1/T2/T3 tính từ submit login; kiểm count, pagination, số hạng mục từng gói hiện và người gửi. Cả bốn lượt có đủ KPI `[7,0,4,8]` và không có lỗi xác minh nguồn.

| SHA | Login response (ms) | T1 (ms) | T2 (ms) | T3 (ms) | GET trước T2 | Items | Bytes trước T2 | Gói sửa chữa sau click (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| d01b1d9 | 587 | 3308 | 4986 | 5052 | 60 | 8 | 79903 | 1374 |
| 9fd9b22 | 766 | 3504 | 4490 | 4556 | 55 | 3 | 76451 | 2435 |
| 9fd9b22 | 651 | 3407 | 4372 | 4468 | 55 | 3 | 76420 | 2361 |
| d01b1d9 | 691 | 3553 | 5399 | 5466 | 60 | 8 | 79869 | 1682 |

T2 p50 5.193 → 4.431 ms (−14,7%). T3 p50 5.259 → 4.512 ms. Mốc đích Gói sửa chữa p50 1.528 → 2.398 ms, do phần items chưa hiển thị được đọc khi chuyển màn. Cần cân nhắc cùng mốc người dùng thực tế, không báo cải thiện toàn luồng. Hai mẫu mỗi bản chưa đủ p95 có ý nghĩa. Dashboard vẫn `TARGET_NOT_MET` với mục tiêu 1–2 s.

Một lượt riêng `9fd9b22-expand`: T2 5.769 ms; 3 → 8 dòng sau 1.427 ms, thu gọn 8 → 3, KPI `[7,0,4,8]`; Gói sửa chữa sau click 1.928 ms. Không đưa lượt có thêm thao tác mở rộng vào cặp A/B. Trace cục bộ `artifacts/v3-paired-dashboard-runtime.jsonl`.

## Kiểm tra transport cùng preview

Chín GET WebSession ẩn danh qua 4420 trả 401 `application/problem+json`. Ba lần đầu 799–838 ms, sáu lần dùng kết nối lại 170–190 ms. CA mkcert công khai đã được nạp cho Node sau khi probe đầu tiên trả `UNABLE_TO_VERIFY_LEAF_SIGNATURE`. Lookup chứng chỉ Windows và Chrome vẫn bật. Sau các lượt Dashboard, `/login` trả 200 nhưng hai lượt WebSession qua proxy chờ 6/8 giây rồi `ECONNRESET`; trực tiếp Ubuntu trả 401 với correlation ID `bf3a353c-0322-4cad-9a2f-5b2c65ac346a`. Các lượt AI sau Dashboard không có mốc 252 hợp lệ. Chưa đủ dữ kiện để kết luận lỗi thuộc stale socket, heartbeat hay stdout của runner.

Khởi động lại cùng port 4420, ghi log proxy trực tiếp vào file thay cho stdout. Lượt PM 252 sau đó có 292 HTTP response qua proxy: 286 HTTP 200, 4 HTTP 206, 2 HTTP 401 ban đầu; 286 response dùng socket tái sử dụng. Trình duyệt ghi 3 Range 206 và 3 request Range bị hủy khi chuyển phát hiện. Không có HTTP 5xx trong lượt này. Thay đổi harness và việc khởi tạo pool mới diễn ra cùng lúc, nên chưa cô lập được nguồn lỗi timeout trước đó.

## P01 · Lượt kiểm 252 tại `9fd9b22`

Chrome, cùng PM, job và Backend, preview 4420 sau khởi động lại. Login → dashboard route 861 ms. Lần mở review có dòng đầu 2.648 ms; đủ danh sách 4.006 ms; đủ facts/state 41.186 ms gồm 245 chờ duyệt, 5 đã xác minh, 2 báo sai. 3 GET trang, 252 facts (200), 7 current decision (200), 5 Defect (200). Ba lượt chọn giữa/đầu/cuối 45/64/48 ms, mỗi lượt 0 GET facts/current decision. TransferSize API do Resource Timing ghi 602.719 byte; chưa tính toàn bộ video. Các mốc này đo DOM, không xác minh frame giải mã/GPS. `TARGET_NOT_MET` Full Data Ready 5 s.

Runner video Playwright lần đầu thiếu CA của Node, hai lượt timeout login. Lần thử tiếp theo nhận session role PM nhưng runner kiểm duy nhất PROJECT_MANAGER; sửa cho chấp nhận cả hai giá trị theo `authStore.ts`. Lượt cuối xác thực đúng nhưng timeout điều hướng review, có ba request client abort. Lượt cuối chạy chồng với typecheck/regression nên không dùng vào so sánh thời gian. Trace cục bộ `artifacts/v3-ai-pm-verified.jsonl`, `artifacts/v3-paired-transport.jsonl`, `%TEMP%/roadguard-v3-pm-252-singlepreview.jsonl`.

## P03 · Dashboard PM package split · 06/12/2026

Bản làm việc tách GET catalog khỏi GET items. Khi Dashboard chưa mở rộng, items chỉ được đọc cho ba gói hiển thị. Khi mở rộng, phần còn lại đọc theo query key riêng và không làm mất ba dòng đầu. Test model 7/7 và build Ubuntu qua.

| Bản | Lượt hợp lệ | T3 Dashboard | GET tới T3 | Trạng thái |
| --- | ---: | ---: | ---: | --- |
| `d01b1d9`, preview 4419 | 3 | 5.665–6.579 s | 60 | Đối chứng |
| candidate, preview 4420 | 0 | — | — | `BLOCKED_EXTERNAL`, Vite proxy lỗi TLS trước login |

Preview candidate trả HTTP 500 `text/plain` hoặc timeout tại `/api/v1/auth/web/session`, trong khi Ubuntu trực tiếp trả 401 khi chưa có phiên. Vì vậy không dùng lượt candidate để báo giảm thời gian.

## P01 · Đọc đủ 252 phát hiện REAL của PM Kênh Đông

Chrome chạy Vite preview HTTPS qua cùng Backend Ubuntu và cùng cấu hình pool. Mỗi bản có một lượt mở đầy đủ trong cùng vai trò và job `4ec6d5e5-6490-4356-84db-76bb770bb942`. Full Data Ready đợi toàn bộ facts và trạng thái được xác minh.

| Build | Dòng đầu (ms) | Đủ 252 dòng (ms) | Full Data Ready (ms) | Trang | Facts | Current decision | Defect | Lỗi chi tiết |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `adc8fe3`, preview 4416 | 1.795 | 3.325 | 51.298 | 3 | 252 | 252 | 5 | 0 |
| Bản đọc disposition REAL, preview 4417 | 2.796 | 4.299 | 33.794 | 3 | 252 | 7 | 5 | 0 |

Bốn lượt chọn sau khi đọc đủ mất 50, 36, 37 và 35 ms tới mốc chọn trên DOM, thêm 0 GET facts/current decision. Cần đo riêng frame và GPS tương ứng. Dòng đầu và danh sách đủ chậm hơn ở lượt ứng viên. Một mẫu mỗi bản chưa đủ kết luận p95. Mục tiêu Full Data Ready 5 giây vẫn chưa đạt.

Preview 4415 thiếu pool nhận đủ 252 ID sau 5.556 ms và có bốn lỗi chi tiết. Tám cặp GET thăm dò contract chạy xen vào lượt này, vì vậy số đếm request của lượt đó không dùng cho so sánh A/B.

## Ubuntu transport · 06/12/2026

Mỗi nhánh có 24 GET WebSession ẩn danh, 8 vòng xen kẽ và tối đa 3 request đồng thời. Cả 96 lượt nhận 401 như mong đợi, 0 timeout. Hai preview phục vụ cùng bundle. Node 22.16.0 dùng CA hệ điều hành để xác minh TLS localhost.

| Đường đi | TTFB p50 / p95 | Min–max | Socket tái sử dụng |
| --- | ---: | ---: | --- |
| Node → Ubuntu, mô phỏng Vite mặc định `agent: false` | 726 / 1.026 ms | 599–1.157 ms | 0/24 |
| Node → Ubuntu, HTTPS keep-alive | 207 / 795 ms | 164–803 ms | 14/24 |
| Node → Vite preview baseline → Ubuntu | 808 / 1.094 ms | 714–1.106 ms | Đo ở hop localhost |
| Node → Vite preview với pool → Ubuntu | 197 / 1.124 ms | 188–1.210 ms | Đo ở hop localhost |

p95 preview tăng 30 ms dù p50 giảm 611 ms. Queue p95 direct là 6/5 ms. Mẫu direct dùng hai socket rảnh, cấu hình FE dùng bốn để giữ cả nhóm ba request trong phép đo preview. Dashboard, AI, media và Vercel cần phép đo riêng. [Mẫu thô](ubuntu-transport-samples.jsonl)

## PM Kênh Đông · Preview `2161bb1`

Chrome trên HTTPS localhost 4412 với phiên người dùng đăng nhập sẵn, production asset `index-DnLYWXIh.js`, upstream Ubuntu. Mẫu chẩn đoán một phiên, chưa đủ mẫu A/B hoặc p50/p95.

| Route và mode | Dữ liệu đã kiểm | Số đo |
| --- | --- | --- |
| R19 · Deep link AI và F5 | Hai lượt mở đầu bị chặn. Lượt đầu task 500, lượt thứ hai dataset 500. WebSession 200 mỗi lượt. | Chưa có T2/T3 trong hai lượt. |
| R19 · Deep link thứ ba | Trang offset 0/100/200 đều 200. UI có 252/252 ID duy nhất. Tại 183.391 ms có 250 mục đã đọc và 2 lỗi chi tiết, đã retry đúng hai mục. | GET trang cuối kết thúc ở 5.406 ms từ document navigation. UI xác nhận đủ chi tiết tại lần quan sát 224.651 ms, gồm thời gian chờ thao tác retry. Hai lượt retry mất 1.443 và 1.415 ms, mỗi lượt 2 GET 200. |
| R19 · Chọn mục đã đọc | Thứ tự ordinal giữa/đầu/cuối/73. Mã chi tiết khớp lựa chọn và không GET facts/decision lại. Telemetry 200, video native Range 206, trình phát đã giải mã frame. | T4 theo frame đầu báo đúng mã chi tiết 16/33/27/62 ms. Chưa đo T5 khớp frame, bbox và GPS trong lượt này. |
| R14 · Mở Đợt bay từ sidebar | 6 GET nguồn mới gồm 2 HTTP 200 và 4 HTTP 500. UI báo lỗi tải dữ liệu. | GET nguồn cuối kết thúc sau 1.741 ms. T2/T3 chưa xác minh. |
| R14 · Deep link Đợt bay | Lịch hiện 21 hồ sơ gồm 14 nhiệm vụ và 7 kế hoạch trong 8 dự án. Chuyển sang Danh sách có 21 ID duy nhất, lọc Nhiệm vụ còn 14 ID thuộc tập ban đầu. | 17 response nguồn trả 200. Response nguồn cuối trong cửa sổ quan sát ở 25.888 ms. Lọc Nhiệm vụ trong phiên mất 7 ms. |
| R14 · F5 danh sách đã lọc | URL giữ `flightView=list&flightFilter=TASK` và UI có 14 ID duy nhất. | Cả 16 GET nguồn trả 200, UI có đủ 14 dòng ở 5.375 ms. |
| R47 · Mở Nhật ký từ sidebar | HTTP 200, 14.113 byte. UI có 28 dòng và mở được chi tiết sự kiện đầu. Backend báo nguồn chưa đầy đủ. | Response timeline sau 1.032 ms. |
| R47 · Quay lại trong phiên | Thấy 28 dòng và 0 GET API hoàn tất trong cửa sổ quan sát. | 60 ms, polling 50 ms. |
| R47 · F5 | 28 ID sự kiện duy nhất, hết cursor, 28 dòng UI, `PARTIAL`. | Timeline 200 ở 3.038 ms, UI đủ dòng ở 3.047 ms, 14.113 byte. |

[Mẫu theo lần chạy](runtime-samples.jsonl) · [Lỗi môi trường](BLOCKERS.md)

## P04-B · Chi tiết dự án → Tim tuyến Sup

Ba lượt mỗi bundle qua Chrome localhost 4406, cùng dự án Sup và upstream Ubuntu. Điều hướng trong cùng phiên trình duyệt bằng History API. Đo từ chuyển route đến response `/work-package`.

| Bản | p50/p95 (ms) | GET `/projects` sau khi chuyển route |
| --- | ---: | ---: |
| `a4272b0` | 2.261 / 2.276 | 1 |
| `cfa93db` | 1.491 / 1.534 | 0 |

Cả sáu lượt `/work-package` trả 200. Mốc này đo phạm vi tuyến đọc từ Backend. Cần đo riêng render bản đồ, bộ phân đoạn, đổi phiên bản và vai trò PM. Trace `%TEMP%/roadguard-v3-alignment-catalog.jsonl`.

## P04-A · Chi tiết nhân sự dự án Sup qua deep link

Ba lượt mỗi bundle, cùng dự án, tài khoản Sup, preview localhost 4406 và Backend Ubuntu. Mốc đo từ mở deep link đến khi dữ liệu thành viên hiển thị cùng điều khiển lịch sử.

| Bản | p50/p95 (ms) | GET thành viên bắt đầu sau GET overview đầu tiên (ms) |
| --- | ---: | ---: |
| `cb86a93` | 5.720 / 5.790 | 1.675–2.227 |
| `a4272b0` | 4.024 / 4.084 | 4–5 |

Cả sáu GET thành viên trả 200. Trace `%TEMP%/roadguard-v3-project-overview.jsonl` dừng tại mốc nhân sự, khi một GET overview khác vẫn chạy ở bản mới. Chưa đo lifecycle, toàn bộ chi tiết, đổi dự án hoặc lượt PM.

## P03-B · Dashboard Sup từ login tới KPI nghiệm thu

Chrome qua HTTPS preview localhost 4406, cùng tài khoản Sup và upstream Ubuntu, năm lượt mỗi bundle. p95 dùng nearest rank.

| Bản | KPI p50/p95 (ms) | Login → route p50/p95 (ms) | GET overview, summary, timeline mỗi lượt |
| --- | ---: | ---: | ---: |
| `675e7d4` | 7.513 / 7.800 | 2.506 / 2.715 | 17 |
| `cb86a93` | 6.826 / 7.290 | 2.405 / 2.874 | 17 |

GET đầu tiên của báo cáo bắt đầu sau overview 723–924 ms ở baseline và 0–2 ms ở bản mới. Cả 170 response trong ba nhóm trả 200. Trace `%TEMP%/roadguard-v3-sup-dashboard.jsonl` ghi cả request và response, 34 sự kiện mỗi lượt. Mốc KPI kiểm giá trị hạng mục trên UI. Full Data Ready, Functional Ready và byte trên toàn Dashboard chưa được đo.

## P02 · Dashboard Sup → Báo cáo KPI

Chrome 1920×1080, production build localhost và cùng Backend Ubuntu. Năm lượt trên mỗi bản, mỗi lượt dùng phiên trình duyệt mới. Đo từ click menu đến khi nhóm chỉ số chính của dự án hiển thị. Baseline `dcd6e1d` có p50/p95 1.298/1.542 ms và min–max 1.184–1.542 ms. Bản `675e7d4` có p50/p95 383/411 ms và min–max 364–411 ms. Cả hai bản 5/5. Một lượt chuẩn bị công cụ đo bị hủy trước khi ghi mẫu do selector nút đọc lại, đã sửa script.

Dashboard đã nhận HTTP 200 cho summary đúng project trước click. Sau click, summary filter rỗng giảm từ 1 GET xuống 0 trong từng lượt. Bấm “Tải lại tổng hợp” gửi GET và trả HTTP 200 trong cả 10 lượt. Trace ở `%TEMP%/roadguard-v3-report-summary.jsonl`. Mẫu này chưa đo toàn bộ bản đồ, geometry, nguồn lịch sử, export, cold deep link hoặc đường dẫn Vercel.

P01-D `efe6ffd`. Test tái hiện hai current decision cùng Defect với 2 GET trùng trước sửa, 1 GET dùng chung sau sửa. Lần đọc sau khi GET đã hoàn tất phát request mới. Đây là số lần gọi trong regression test. Thiếu fixture liên kết để đo p50/p95 runtime.

| Run | SHA / môi trường | Fixture | Cache | T1–T5 | T6 | GET | Kết quả |
| --- | --- | --- | --- | --- | --- | ---: | --- |
| v3-p00-0d5dc23 / 1 | 0d5dc23, preview HTTPS 4405, Ubuntu proxy, Chrome headless 1920×1080 | PM, deep link từ fixture lịch sử | HTTP cache disabled | Chưa có mốc sẵn sàng nào, 0 card sau 90 s | Chưa đo | 8 | GET dataset HTTP 404 |

Raw local `artifacts/roadguard-ai-perf/v3-p00-0d5dc23.jsonl`. Chạy `node tools/benchmark-ai-review.mjs` với `RG_AI_PORT=4405`, `RG_AI_SAMPLES=1`, `RG_AI_DURATION=90000`, `RG_AI_BUILD=v3-p00-0d5dc23`. Runner hiện chọn fixture lịch sử và chưa đo đủ các mốc V3.

V2 nêu trong `reports/ROADGUARD-AI-PERFORMANCE.md`. Các số V2 chỉ dùng đối chiếu lịch sử. Chưa đủ mẫu p50/p95, PM/Sup apples-to-apples, full candidate metadata, byte và các chế độ cache ở runtime hiện tại.

## P01-A/B · Danh sách AI, Sup

Năm lượt xen kẽ mỗi build trên Chrome headless 1920×1080, HTTP cache disabled, cùng job 156 phát hiện và Ubuntu upstream qua preview HTTPS cổng 4405 và 4406. Mốc tính từ deep link sau đăng nhập. P95 dùng nearest rank và bằng max với n=5.

| Build | T1 p50 / p95 | T2 danh sách p50 / p95 | T2 min–max | GET danh sách | Byte danh sách | Lỗi |
| --- | --- | --- | --- | ---: | ---: | ---: |
| 0d5dc23 | 5,07 / 5,41 s | 20,87 / 25,31 s | 18,71–25,31 s | 16 | 31.780 | 0/5 |
| P01-A/B | 4,80 / 5,75 s | 5,85 / 6,74 s | 5,20–6,74 s | 2 | 25.519 | 0/5 |

Sup probe 11 job: cả bốn limit 10/25/50/100 đều trả 200, offset/limit/job/attempt đúng ở trang đầu. Trên job 156, một lượt đọc tuần tự mỗi size đo 12,743 / 6,097 / 3,922 / 1,647 s và 16 / 7 / 4 / 2 GET tương ứng. Raw đã rút gọn lưu tại `%TEMP%/roadguard-v3-browser.jsonl` và `%TEMP%/roadguard-v3-sup-full-pagination.json`. T2 danh sách hiện vẫn trên 5 s. Fixture PM 252 và T2 metadata/state, T3–T6 cần đo riêng.

## P01-C · Tải chi tiết

Một lượt probe mỗi mức trên cùng 24 ID của job Sup, tất cả GET facts hợp lệ. Mức 4 giữ p95 mỗi GET gần mức 2 và giảm thời gian cả lô. Mức 6 chỉ giảm 97 ms và tăng p95 mỗi GET 576 ms.

| GET đồng thời | Thời gian đủ 24 | P95 mỗi GET |
| ---: | ---: | ---: |
| 2 | 10,15 s | 1,02 s |
| 4 | 5,62 s | 1,16 s |
| 6 | 5,52 s | 1,74 s |
| 8 | 4,54 s | 1,69 s |
| 12 | 4,02 s | 2,08 s |

Trên preview 4406, một lượt Chrome Sup hiển thị đủ 156 dòng sau 5,25 s và không còn dòng chờ hoặc lỗi đọc chi tiết sau 49,14 s. Ghi nhận 156 GET facts/decision, 0 HTTP lỗi trong nhóm này. Mẫu này chưa đo T4, video, PM hoặc p95 T2 metadata. Raw tại `%TEMP%/roadguard-v3-sup-candidate-concurrency.json` và `%TEMP%/roadguard-v3-details.jsonl`.

P01-E trên cùng job Sup xác nhận GET preview HTTP 200 với trạng thái READY và GET telemetry HTTP 200. Hai correlation ID lần lượt là `42a41318-8a6e-4cf8-addc-a41ac467f7d3` và `93eb0ef7-d95e-4ab6-880f-5592e537732b`. Cần đo Range, frame thực sau seek và ánh xạ bbox/timestamp để nghiệm thu media.

## P01-A/C · Đo lại checkpoint 0387f52

Ba lượt deep link Sup sau đăng nhập, Chrome headless và cùng job 156. Dừng thu mẫu khi thay build tại cổng 4406. File trace cục bộ là `%TEMP%/roadguard-v3-0387f52-details.jsonl`.

| Lượt | T1 | T2 đủ 156 | Chi tiết đủ 156 | Lỗi nhóm candidate/decision |
| ---: | ---: | ---: | ---: | --- |
| 1 | 3,74 s | 4,65 s | 55,24 s | 0 |
| 2 | 4,73 s | 5,97 s | Timeout 110 s | Một HTTP 500 |
| 3 | 4,12 s | 5,08 s | 60,91 s | 0 |

T2 danh sách p50 5,08 s và p95 5,97 s theo nearest rank trên ba mẫu. Mỗi lượt nhận 25.519 byte và đủ 156 dòng. Chi tiết hoàn tất 2/3 lượt. Lượt có lỗi phát sinh thêm GET hồ sơ ngoài nhóm AI và được giữ trong kết quả.

Ở lượt 1, WebSession kết thúc tại 0,75 s. Đọc dataset và survey task cùng bắt đầu tại 1,07 s và kết thúc muộn nhất tại 1,86 s. Xác minh work kết thúc tại 2,77 s. Hai trang kết thúc tại 3,72 s và 4,64 s. Dòng cuối xuất hiện khoảng 7 ms sau response cuối. Khoảng 2,77 s đầu của deep link nằm trước hai GET mà probe 1,647 s đã đo. Sai khác giữa các lượt chưa được quy cho riêng FE hoặc Backend.

## P01-F · Dùng chung GET nhiệm vụ và bản nộp

Kiểm thử QueryClient xác nhận thao tác hover/focus và màn thẩm định dùng chung một lượt đọc đang chạy. Phản hồi về sau khi đổi auth epoch bị loại. Chưa có mẫu click qua giao diện PM trên fixture được cấp quyền, nên chưa có số đo trước/sau hay kết luận T3 cho thay đổi này.

## P01-E · Video Sup, ba mốc detection

Một probe Chrome qua preview 4406 xác minh metadata preview đúng source file, cùng độ phân giải 1920×1080 và thời lượng 191,566375 giây. Hai Range `bytes=0-0` trả HTTP 206, lần lượt có `Content-Range: bytes 0-0/322391190` và `bytes 0-0/159917009`. TTFB 743/936 ms. `loadeddata` 1.549/1.440 ms.

| Mốc detection | mediaTime ở cả hai nguồn | Gốc tới callback khung hình | Preview tới callback khung hình |
| ---: | ---: | ---: | ---: |
| 143,018 s | 143,017875 s | 1.538 ms | 5.601 ms |
| 186,019 s | 185,977458 s | 2.193 ms | 2.775 ms |
| 149,024 s | 149,023875 s | 4.585 ms | 1.872 ms |

So sánh 32×18 RGB cho sai khác trung bình 1,78–2,39/255. Chưa nghiệm thu bbox/GPS, auto-pause, play liên tục, dropped frames và các nhánh lỗi quyền. Giữ nguồn gốc sau lượt thử. Trace số đo tại `%TEMP%/roadguard-v3-sup-media-frames.json`.

## P01-C · Probe toàn bộ 156 facts Sup

Năm lượt mỗi mức, cùng job và Backend Ubuntu. p50/p95 theo nearest rank. Thời gian chạy lô tính cả lượt kết thúc với dữ liệu thiếu.

| Worker | Đủ 156 | Lô p50/p95 (s) | Mục ưu tiên p50 (ms) | Throughput min–max (facts/s) | HTTP 500 / lỗi transport |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 2/5 | 46,927 / 58,596 | 924 | 2,5–4,1 | 5 / 7 |
| 6 | 2/5 | 29,144 / 36,732 | 1.021 | 4,1–5,9 | 7 / 2 |
| 8 | 0/5 | 31,889 / 42,224 | 1.542 | 3,6–5,1 | 1 / 8 |
| 12 | 3/5 | 29,664 / 42,418 | 1.816 | 3,7–5,4 | 1 / 3 |

Giữ cap 4 với slot ưu tiên. Mức cao hơn tăng độ trễ mục ưu tiên và chưa đạt đủ dữ liệu ổn định. Probe chưa chạy song song decision hoặc video. Trace `%TEMP%/roadguard-v3-full-concurrency-samples.jsonl` giữ từng lượt, foreground GET và correlation ID.

## P01-F · Vào lại danh sách bằng browser Back

Chrome Sup, cùng upstream và job 156, production build qua localhost. Một phần phép đo trùng thời gian probe worker. Số liệu dùng nearest rank trên lượt thành công.

| SHA | Thành công | Cold T2 danh sách p50/p95 (s) | Back T2 danh sách p50/p95 (s) | GET work + page khi Back |
| --- | ---: | ---: | ---: | ---: |
| `dcd6e1d` | 5/5 | 4,565 / 10,270 | 3,408 / 3,693 | 1 + 2 |
| `f43ebc8` | 4/5 | 5,194 / 6,063 | 0,791 / 1,067 | 1 + 0 |

Một lượt trên bản mới timeout ở form login. Cold cả hai bản đều cần một GET work và hai GET page. Chưa xác nhận cải thiện cold hoặc tách đầy đủ auth, discovery, queue, parse và render. Mốc đo chỉ xác nhận tập ID danh sách. T3, facts/state và hover PM còn thiếu mẫu. Trace `%TEMP%/roadguard-v3-list-revisit-paired.jsonl`.
## P05 — Chi tiết nhiệm vụ khảo sát Sup

Chrome headless qua HTTPS preview và cùng Backend Ubuntu, HTTP cache disabled. Mở danh sách rồi chuyển trong phiên đến cùng TASK. Mốc kết thúc là phần “Phạm vi khảo sát” đã hiển thị. Sáu lượt tuần tự xen kẽ, 6/6 hiển thị chi tiết và không timeout.

| SHA | Mẫu ms | p50 ms | Min–max ms |
| --- | --- | ---: | ---: |
| `bc65740` | 3.545, 3.180, 3.280 | 3.280 | 3.180–3.545 |
| `4d9e12c` | 2.557, 2.486, 2.370 | 2.486 | 2.370–2.557 |

Trace `%TEMP%/roadguard-v3-p05-task-paired.jsonl` ghi GET thành viên khởi động cùng GET work-package ở bản sau. Mẫu sơ bộ, còn thiếu p95 đủ mẫu, mốc video và nghiệm thu toàn route. P02 và P09 có regression test giảm lượt đọc lặp, còn thiếu benchmark runtime riêng.

## P07-A · Đọc lịch sử và bản nộp FIELD

Chrome headless, HTTPS preview, Backend Ubuntu và cùng một nhiệm vụ có bản nộp trong phạm vi Sup. Probe tái hiện hai thứ tự GET của `ebb5bcd` và `9a1d56a` trong cùng phiên, ba lượt mỗi thứ tự xen kẽ với HTTP cache tắt. Mốc kết thúc là JSON của cả ba response đã đọc và xác minh quan hệ task/submission. Đây là phép đo đường đọc HTTP. Mốc modal và p95 còn thiếu.

| Thứ tự GET | Thành công | Mẫu ms | p50 ms | Min–max ms | GET/lượt |
| --- | ---: | --- | ---: | ---: | ---: |
| Chi tiết → lịch sử → bản nộp | 3/3 | 2.792, 2.365, 2.031 | 2.365 | 2.031–2.792 | 3 |
| Chi tiết → lịch sử và bản nộp song song | 3/3 | 1.777, 1.594, 1.501 | 1.594 | 1.501–1.777 | 3 |

Trace `%TEMP%/roadguard-v3-p07-field.jsonl`. Không có lượt lỗi hoặc timeout trong sáu lượt.

## P06-A · Phân loại kỹ thuật trong Hộp thư Sup

Chrome headless qua HTTPS preview, Backend Ubuntu, HTTP cache tắt. So bản `bc65740` (cùng code Hộp thư với `ebb5bcd`) và `5072c6f`, dùng cùng hồ sơ có phản ánh nhưng chưa liên kết Defect. Mốc là khối phân loại kết thúc trạng thái tải.

| Bản | Thành công | Mẫu ms | GET Case trên lượt thành công |
| --- | ---: | --- | ---: |
| Trước | 3/3 | 3.189, 3.175, 3.225 | 2 |
| Sau | 2/3 | 2.257, 2.272 | 1 |

Một lượt sau timeout khi chờ form login. `%TEMP%/roadguard-v3-p06-report-case.jsonl` lưu trace và lượt lỗi. Mẫu này đo khối phân loại của hồ sơ chưa có Defect. Full Data Ready của drawer, ảnh và phân loại có Defect còn mở.

## P07-B · Nguồn Defect và FIELD

Probe Chrome Sup, Ubuntu, sáu lượt xen kẽ hai thứ tự. GET Defect trả 403 trong cả sáu lượt. Ở hai lượt song song, GET FIELD bắt đầu tại 0–1 ms và đọc thành công JSON tại 834 và 1.708 ms. Lượt song song còn lại kết thúc phép đo trước khi thu được response FIELD. Hai lần chạy trước đó gặp lỗi kết nối localhost và form login chưa xuất hiện. Trace `%TEMP%/roadguard-v3-p07-source.jsonl`. Chưa có mẫu cùng hoàn thành hai nhánh hoặc mốc sẵn sàng của modal.

## P08 · Chuông thông báo → Hộp thư thông báo Sup

Chrome, preview HTTPS qua Ubuntu, phiên mới, HTTP cache tắt. Mỗi cặp mở chuông rồi bấm “Xem tất cả thông báo”. Mốc feed đợi bộ đếm sau khi GET đầu trang thành công. Mốc tiếp nhận/thời hạn đợi cả hai panel hiển thị số dòng hoặc trạng thái rỗng do API xác nhận.

| Build | Feed, 5 mẫu (ms) | p50 | Tiếp nhận và thời hạn, 5 mẫu (ms) | p50 |
| --- | --- | ---: | --- | ---: |
| `10b133d` | 663, 877, 828, 804, 904 | 828 | 1977, 2120, 2127, 1964, 2260 | 2120 |
| `04af850` | 718, 814, 723, 793, 951 | 793 | 1803, 2058, 1899, 2154, 2202 | 2058 |

Mỗi lượt có 0 yêu cầu, 1 thời hạn, 6 GET thuộc chữ ký theo dõi và 6 HTTP 200. Chưa đạt 200–300 ms. Ít mẫu để kết luận p95. Trace tạm `roadguard-v3-p08-paired.jsonl`. Probe cũ `roadguard-v3-p08-notifications.jsonl` có bốn lỗi selector và một mẫu 416 ms chỉ đo feed. Chi tiết, phân công và PM cần đo riêng.

## P01, P07, P09, P10 · Kiểm thử có đếm lượt đọc

| Phép thử | Trước | Sau | Điều kiện |
| --- | ---: | ---: | --- |
| Tracker AI, 5 work | 246 ms | 139 ms | p50 trên 5 cặp tại service, transport giả lập độ trễ 30 ms, 7 GET, giữ thứ tự. |
| Resume PDF đã VERIFIED | 2 GET | 1 GET | Kiểm tra cùng file/session, không POST, trả ETag đã xác minh. |
| Nhấp hai lần ảnh nghĩa vụ | 2 GET | 1 GET | Cùng evidenceId trong hạng mục đang mở. Blob URL còn sau khi đóng giảm từ 3 xuống 0. |
| Hover chi tiết A rồi điều hướng B | 2 reads | 0 reads | QueryClient thực, với PM và Sup, cả trường hợp module đang import. |
| Gói sửa chữa → Nghiệm thu | 2 GET members | 1 GET | Cùng project và role, HTTP fixture. Item/history đọc mới trong cả ba lượt mở. |

Các phép đếm trên dùng dữ liệu kiểm thử tại service/component. Tốc độ qua Ubuntu và bộ nhớ trình duyệt là các mốc riêng.

## PM Kênh Đông, Dashboard và Ngoại tuyến

Chrome 1920×1080 trên preview local, API Ubuntu. Trong bảng, mỗi mốc tính từ điều hướng trừ khi ghi rõ. Các lần đăng nhập mới, lỗi HTTP, lỗi transport và lượt không hoàn tất được giữ riêng. [Mẫu theo lần chạy](runtime-samples.jsonl)

| Phép đo | Kết quả thực tế |
| --- | --- |
| AI PM, job 252, hai lần mở | Dòng đầu 4.162 / 4.339 ms. Đủ danh sách 5.868 / 6.681 ms. Lượt đầu một GET current decision bị hủy tại trình duyệt, 251 đủ và một dòng lỗi sau 163.269 ms. Lượt hai đủ 252 sau 165.730 ms, gồm 245 chờ duyệt, 5 đã xác minh, 2 báo sai. 3 GET trang, 252 facts, 252 current decision, 5 Defect. Mở giữa/đầu/cuối 81/72/133 ms, 0 GET facts hoặc decision bổ sung. |
| AI PM T14, job 41 | Chủ động ngắt một GET current decision tại client. 40 dòng đủ và một dòng báo lỗi. Bấm Thử lại thêm 1 facts, 1 current decision, 1 catalog, 0 GET danh sách. Sau 1.680 ms, đủ 41/41. Mốc từ đầu trang 31.465 ms. Lượt đầu retry trong 1.984 ms nhưng runner đợi 252 dòng với fixture 41, loại mốc list/full của lượt đầu. |
| AI Sup T19, 5 lượt chọn trên job 156 | Sau `5ddc8c0`, khung giải mã và bbox khớp 5/5, trước 3/5. T4 lần lượt 25,1 / 24,5 / 19,7 / 19,5 / 121,9 ms. Frame+bbox 2.811 / 1.569 / 2.634 / 7.234 / 261 ms. |
| Dashboard → Gói sửa chữa | Năm cặp mỗi role, 8 dự án. PM trước 0/5 đủ T2 do gán cứng số hạng mục. Sau 3/5 đủ, T2 p50 13.586 ms và T3 p50 13.659 ms. Có 1 lỗi transport GET packages và 1 timeout login. Sup 0/5 cả hai bản, thiếu chiều dài/số liệu tổng hợp. |
| Dashboard build cuối `1e52f5b` | PM login response 1.772 ms, T1 8.334 ms, T2 13.043 ms, T3 13.103 ms, 60 GET trước click. Sup login response 1.658 ms, T1 5.970 ms, thiếu T2/T3 trên cùng phạm vi. |
| Ngoại tuyến PM trước/sau | Mở ngay 2.027/1.928 ms, đổi dự án 1.131/848 ms, quay lại 22/37 ms, F5 4.628/3.415 ms. 5 lượt ấm sau 101/61/85/80/85 ms. |
| Ngoại tuyến Sup trước/sau | Mở ngay 2.080/2.170 ms, đổi dự án 754/865 ms, quay lại 15/12 ms, F5 3.607/3.668 ms. 5 lượt ấm sau 64/67/128/78/59 ms. |
| Dự án Sup → Báo cáo rủi ro | Mốc đủ lựa chọn dự án p50 7.150 → 491 ms, 3 cặp, 8 dự án cùng digest. Phần KPI theo dự án cần đo riêng. |

Ngoại tuyến so bản `10b133d` với build `BaBGGgio`. Mỗi lần mở mới, đổi dự án lần đầu hoặc F5 có một GET devices. Quay lại và 5 lượt ấm có 0 GET devices. Cả hai dự án trả 0 thiết bị cho các lượt đo. Runner đối chiếu cursor cuối, lựa chọn dự án, số dòng, trạng thái rỗng và điều khiển theo vai trò. Các mẫu nhỏ chưa đủ kết luận p95.

## AI Video sau `9edd02c`

Regression runner tái hiện lỗi trước sửa và PASS sau `ea95e39` với frame đúng đến trước `seeking`, callback candidate cũ đến sau `seeked`, phát tiếp và chọn mục chưa hydrate. Hai lượt Playwright job 252 chưa hoàn tất. Lượt đầu runner dùng route Sup với PM, đã sửa. Lượt thứ hai vào đúng route nhưng timeout trước khi đủ 252, có nhiều `net::ERR_ABORTED`. Không có mốc frame/overlay hợp lệ để so sánh. Trace `artifacts/v3-ai-video-race-runtime.jsonl`.

P01 Full Data Ready đã đo trước đó 252 facts/34,856 s, throughput hiệu dụng 7,23 facts/s. Mục tiêu 5 s cần tối thiểu 50,4 facts/s cho riêng lượng facts; discovery, decision, parse và render còn dùng ngân sách đó. Probe Sup 156 trước đây ở cap 4–12 chỉ đạt 2,5–5,9 facts/s và có lỗi. Giữ giới hạn hiện tại. Chưa có bằng chứng warm/F5 đạt 5 s.

Dashboard Sup `76c46fd`: kiểm thử dữ liệu AVAILABLE, thiếu metric, PARTIAL và status trùng. Chưa có mẫu timing hợp lệ sau sửa.

## Runtime bổ sung 06/12/2026 (`76c46fd`)

| Role | Mốc | Kết quả |
| --- | --- | --- |
| Sup | Login / T1 | 569 / 2247 ms |
| Sup | T2 | timeout 30 s; 8 dự án, catalog/active/warranty/openDefects/activities true, length/repair false, sourceError false |
| PM | AI 252 | session 200, route /pm/drone-mission/{id}, timeout 120 s tại list-and-facts; 0 hàng, video chưa mount |

Trace `artifacts/v3-sup-acceptance-final.jsonl` và `artifacts/v3-ai-final-runtime.jsonl`. Giữ lỗi lần đầu sandbox EACCES và lần nhập sai cột đăng nhập (email chưa hợp lệ) riêng, không dùng làm mẫu latency. Tập trace proxy tích lũy có 1103 HTTP 200 dùng socket lại, 447 socket không dùng lại, 19 HTTP 206 và hai EACCES tại thời điểm kiểm kê; không thể quy toàn bộ ERR_ABORTED cho TLS hoặc Backend. Các số liệu chưa đủ p95 mới.

## P04 — Đọc CRS khi đổi bản nháp

| Mẫu | Trước | Sau | Kết quả |
| --- | ---: | ---: | --- |
| Regression cùng project, chuyển sang draft | 2 GET CRS | 1 GET CRS | PASS test; không đo độ trễ giả lập |
| Sup catalog 8 project, mở 2 tim tuyến | — | 2.727 / 2.202 ms | Mốc DOM đúng scope, canvas; còn 2/1 GET pending |
| PM Kênh Đông catalog 8 project, mở tim tuyến | — | 1.756 ms | Mốc DOM đúng scope, canvas; 3 GET pending. Lượt project kế timeout |

Mẫu runtime tại `artifacts/v3-p04-runtime.jsonl`, preview localhost HTTPS nối Ubuntu. Sup CRS mỗi lượt HTTP 200, work-package/geometry/segment-sets HTTP 200. Không dùng thời điểm DOM để kết luận Full Data Ready hoặc p95. Lượt sandbox đầu bị EACCES, đã chạy lại bằng preview được phép kết nối. Lượt PM Đường Số 2 có catalog rỗng 200; lượt đúng PM Kênh Đông có 8 project.

## P05 — Song song work-package và gói hình học đã pin

Một lượt Sup trên bản P05 qua HTTPS preview nối Ubuntu hiển thị phạm vi TASK sau 809 ms. Trace `/survey-tasks/{id}` HTTP 200 rồi work-package, geometry-package, members bắt đầu trong 21 ms, đều HTTP 200. GET dataset list và dataset detail cũng HTTP 200. Regression xác minh hai dải chung pin gọi một GET geometry-package, trước đây đọc hai lần.

Loạt A/B 3 lượt mỗi bản thiếu mẫu hợp lệ: bản trước timeout ở selector đăng nhập 3/3, bản sau qua đăng nhập nhưng timeout chờ điều kiện hiển thị chi tiết 3/3. Chưa có p50/p95 hoặc mức cải thiện A/B xác minh được. Mẫu tại `%TEMP%/roadguard-v3-p05-task-paired.jsonl` và `artifacts/v3-p05-transport.jsonl`.


## P06 — Matching và dữ liệu nguồn

- Regression giữ GET nguồn A chưa hoàn tất, xác minh B bắt đầu ngay, lỗi của B được giữ riêng, C về trước A. Hủy nguồn đang chạy chặn phát hành C và bỏ kết quả về muộn. Đây là kiểm thử thứ tự, chưa có số liệu p50/p95 cho fixture matching nhiều phản ánh.
- Chrome Ubuntu qua preview `4438`: Sup nhận đầu GET 200 cho Case/report/ứng viên/nội dung ảnh ở các mốc 3691/4491/4951/4974 ms từ lúc mở login. PM lần lượt 2751/4066/4637/4968 ms. Đây là mốc nhận header tính từ login, gồm các lượt đọc nền. Cả hai role đến được hồ sơ đối chiếu, mỗi role có một GET ứng viên cho fixture. PM có một GET report bị proxy trả 500 trước lần đọc 200. Log `artifacts/v3-p06-runtime.jsonl`, `artifacts/v3-p06-transport.jsonl`.

## P07 — Mở lượt thi công của cùng gói

| Role | Trước | Sau | GET phát sinh sau khi mở |
| --- | ---: | ---: | --- |
| Sup | 528 ms | 282 ms | `/items` và `/history` → chỉ `/history` |
| PM Kênh Đông | 577 ms | 291 ms | `/items` và `/history` → chỉ `/history` |

Chrome qua localhost HTTPS nối Ubuntu, cùng project `99e3994c-353a-4363-8ffc-a40fe4c138e3` và package `d114ec72-a071-494a-926e-bcf31e6c5699`. Bản trước mở danh sách toàn phạm vi, bản sau pin project trước khi mở mục lượt thi công. Số đo bắt đầu tại thao tác mở sau khi bảng đã tải. Lịch sử HTTP 200, 0 lượt ở cả hai bản. Hai lượt sau sửa trước khi pin project timeout tại bước tải bảng, trace proxy có `ECONNRESET` trước TLS. Mỗi ô có một mẫu thành công, chưa đủ p50/p95. Trace `artifacts/v3-p07-execution-runtime.jsonl` và `artifacts/v3-p07-paired-runtime.jsonl`.

P08, Research → RPT-09 qua localhost HTTPS nối Ubuntu. Sup có 8 dự án trùng ID ở cả hai bản, GET danh mục sau chuyển màn giảm 1 → 0. Mốc dropdown và thông báo nguồn kiểm định xuất hiện giảm 1.241 → 393 ms (một lượt mỗi bản). PM bản trước đọc 8 dự án ở Research, GET danh mục RPT-09 bị hủy ở khoảng 15 s. Bản sau dừng ở login, proxy ghi `ECONNRESET` khi đọc WebSession. Chưa đủ mẫu PM, p50/p95 hoặc mốc kết quả kiểm định. Trace `artifacts/v3-p08-research-runtime.jsonl`.

## P10 — Phạm vi đọc hồ sơ nghĩa vụ

Regression giữ bốn GET chi tiết ở trạng thái chờ. Khi đổi nghĩa vụ hoặc phiên, trước sửa không có `AbortSignal`, sau sửa hủy 4/4. Khi đổi phiên, không đọc thêm bằng lựa chọn cũ. Chrome Sup qua preview Ubuntu nhận sáu lifecycle 200 với 0 nghĩa vụ nhận chuyển và hai 500 rỗng. Lượt PM dừng ở WebSession 500. Chưa có cặp runtime để tính độ trễ hủy. Trace `artifacts/v3-p10-lifecycle-runtime.jsonl`.

## P09 — Vòng đời socket khi kết nối trực tiếp Ubuntu

Tám GET WebSession ẩn danh trả 401 có correlation ID. Lượt mở socket mới mất 665–814 ms. Pool dùng lại socket sau khoảng nghỉ 1, 6 và 14 giây, tương ứng 205, 196 và 180 ms. Mẫu này không tái hiện reset hoặc xác định idle timeout. Trace `artifacts/v3-transport-idle.jsonl`.

PM vào AI từ Dashboard qua cùng document, login và session 200. GET task nhận 500 tại 565 ms tính từ điều hướng, dataset 200 tại 1.161 ms. Sau 24 giây, giao diện báo lỗi đọc nhiệm vụ, không có candidate và chưa mount video. Proxy ghi reset trước TLS. Lượt này bị chặn ở bootstrap trước GET danh sách, nên không đưa vào thống kê Full Data Ready. Trace `artifacts/v3-pm-in-app-bootstrap.jsonl` và `artifacts/v3-p08-transport.jsonl`.

## P02/P09 — Màn hình tham gia lại GET danh mục đang chờ

Ở regression với TanStack Query thực và adapter kiểm thử, video đang phát giữ GET nền trong hàng đợi. Trước sửa, màn khác cần cùng danh mục nhưng 0 GET được cấp cho tới khi bỏ chặn nền. Sau sửa, đúng một GET bắt đầu ngay khi foreground tham gia. Các mốc này xác nhận thứ tự và dedupe, không đo latency Ubuntu.

Playwright Chrome chạy trên preview 4484, Sup từ Research sang RPT-09 giữ cùng tám ID, 0 GET danh mục thêm, 431 ms tới dữ liệu. Một mẫu thông thường, chưa tái hiện cạnh tranh video trên trình duyệt. Trace `artifacts/v3-p09-session-runtime.jsonl`.

## P08/P09 · Đọc hồ sơ từ modal và theo dõi lỗi upstream

Regression tái hiện query hồ sơ đã xếp hàng, video hết seek và dialog vẫn mở. Bản trước phát 0 GET trong điều kiện này. Bản sửa phát đúng một GET và cả hai consumer nhận cùng dữ liệu. Lượt Chrome build mới đăng nhập được cả hai role. PM nhận HTTP 500 rỗng ở `/profile` và `/me/phone-number`, còn Sup gặp HTTP 500 ở `/projects` trước overview và summary. Chưa có số thời gian form hoặc Dashboard hợp lệ. Trace `artifacts/v3-profile-foreground-runtime.jsonl` và `artifacts/v3-profile-foreground-transport.jsonl`.

Preview 4484, PM Kênh Đông, job 252. Session 200, trang detection đầu 200 với TTFB proxy 282 ms và socket tái sử dụng, correlation ID `87c366d7-b3e0-440f-9079-2776c4063df8`. Trang kế tiếp gặp reset trước TLS. Chrome ghi 100 hàng, 26 hàng lỗi, video `readyState=3` và timeout trước mốc list-and-facts. Chưa đo được seek hoặc Full Data Ready ở lượt này. Trace `artifacts/v3-p09-playwright-ai.jsonl` và `artifacts/v3-p09-transport.jsonl`.

P04/P10 · Preview Chrome đọc dữ liệu Ubuntu. Sup đọc được catalog 8 dự án, work-package, hồ sơ trình, CRS, geometry và danh sách bộ phân đoạn đều HTTP 200. Mốc DOM 3.178 ms có bản đồ và một tuyến, còn một GET pending. Playwright giữ request CRS và work-package của dự án B ở trình duyệt. Khi chọn lại A, cả hai endpoint ghi `net::ERR_ABORTED` trong phép đo 413 ms kể từ lúc chọn B. PM mở Tim tuyến timeout sau khi catalog HTTP 200. Raw cục bộ `artifacts/v3-p04-cancel-runtime.jsonl` và `artifacts/v3-p04-cancel-transport.jsonl`.

## P05/P09 — Danh sách Đợt bay trên Ubuntu

Một mẫu Playwright mỗi vai trò, Chrome 1920×1080, HTTPS preview nối Ubuntu, 8 dự án. Đối chiếu từng ID trong Danh sách với các trang API đã hoàn tất: 7 PLAN và 14 TASK. Lọc TASK giữ đúng 14 ID.

| Vai trò | Lượt | Tổng lịch | Đủ ID trong Danh sách | Lọc TASK | GET catalog/PLAN/TASK |
| --- | --- | ---: | ---: | ---: | ---: |
| Sup | Vào ngay sau login | 2476 ms | 2598 ms | 2783 ms | 17 |
| Sup | Quay lại | 103 ms | 292 ms | 401 ms | 0 |
| Sup | F5 | 2538 ms | 2659 ms | 2770 ms | 17 |
| PM Kênh Đông | Vào ngay sau login | 2911 ms | 3022 ms | 3169 ms | 17 |
| PM Kênh Đông | Quay lại | 187 ms | 326 ms | 451 ms | 0 |
| PM Kênh Đông | F5 | timeout | — | — | 0 |

Mốc tính từ thao tác điều hướng hoặc reload. Hai lượt 401 lúc bootstrap ẩn danh trước đăng nhập và timeout F5 PM được giữ trong trace. Mẫu warm xác nhận dùng lại dữ liệu khi quay lại, chưa đủ để ước lượng p50/p95 hay xác nhận mục tiêu dưới 200 ms cho đủ danh sách. Regression trước/sau tái hiện 0 → 1 GET khi lượt nền bị hoãn. [Trace cục bộ](../../artifacts/v3-p05-foreground-network-runtime.jsonl)

## P06 ảnh nguồn và P07 lượt thi công

- P06. Một mẫu Chrome Playwright mỗi role trên build `1a5b7c7`. Case, nguồn và nội dung ảnh HTTP 200. Từ điều hướng đến khi ảnh giải mã xong là 4.892 ms Sup và 5.403 ms PM. Mỗi role một GET nội dung ảnh. Mở ảnh gốc tái sử dụng Blob URL, phóng to đạt 125%, lớp GPS và bảng thông tin đều hiện. [Trace](../../artifacts/v3-p06-photo-fresh-runtime.jsonl)
- P07. Cùng gói thật và một item, history HTTP 200, 0 GET items bổ sung, 0 lượt được ghi nhận. Từ mở panel đến kết quả trên bản trước/sau là 282/266 ms Sup và 291/293 ms PM. Một mẫu mỗi role, chưa đủ kết luận về độ trễ hay lợi ích trên gói nhiều hạng mục. [Trước](../../artifacts/v3-p07-paired-runtime.jsonl) · [Sau](../../artifacts/v3-p07-history-overlap-runtime.jsonl)

## P08 — Geometry của Báo cáo và Phân tích rủi ro

- Regression theo cùng scope xác nhận số lượt gọi reader geometry giảm từ 2 xuống 1 khi đã prefetch, có lượt mới khi bấm Đọc lại và có lượt mới khi đổi epoch/tài khoản/vai trò.
- Trên Chrome PM Kênh Đông, bản `03375c2` có bốn GET hoàn tất cho tuyến và phân đoạn ở Báo cáo. Lượt Phân tích rủi ro có work-package HTTP 500 từ preview giữa các lượt đọc phụ. Bản sau thiếu cặp runtime đến mốc xác nhận route ID và đọc lại, nên chưa tính chênh lệch độ trễ. [Trace cục bộ](../../artifacts/v3-p08-shared-geometry-runtime.jsonl)

## P02/P05 — Form tạo khảo sát, hạn bảo hành

Một cặp Chrome Playwright trên hai preview HTTPS local, cùng Ubuntu, tài khoản PM Kênh Đông, project `12753989-6f39-4bb7-9c8e-47b651360c2f` và bộ phân đoạn `6aaccdc9-7b2d-4a3d-a084-81f4f23e61a1`. Đo từ chuyển route đến lúc input hiện `max`. Bản `af3ca62` đạt 4.089 ms, 9 GET theo dự án. Bản sửa đạt 3.198 ms, 6 GET theo dự án. Cả hai có `max=2027-12-03T23:59`, các GET theo dự án đều HTTP 200 và không có request ghi nghiệp vụ. Ba lượt bỏ được gồm PM chính, hồ sơ trình geometry và geometry lặp. Hai lượt work-package vẫn có mặt. Raw ở `artifacts/v3-warranty-window-runtime.jsonl`.

Playwright PM Kênh Đông qua HTTPS local, cùng Backend Ubuntu. Form trên `830cf47` sẵn sàng sau 3.605 ms. Bản mới có hai mẫu 3.563 và 2.356 ms, cùng bảy mốc bắt đầu, một Operator và hạn `2027-12-03T23:59`. GET work-package giảm 2 → 1, GET theo dự án giảm 6 → 5. Cỡ mẫu này chỉ đủ xác minh số GET giảm.

A → B → A: B gửi một GET work-package rồi hủy, không khởi tạo geometry, phân đoạn hoặc Operator của B. Chromium giữ response HTTP 200 thật của B để thử trường hợp nhận muộn. A sẵn sàng sau 2.202 ms với năm GET theo dự án. Rời form ở lượt segment-set gửi ba GET phạm vi, hủy một và không mở GET bộ phân đoạn đã pin hoặc Operator. Đăng xuất khi Operator chờ gửi năm GET phạm vi, hủy một, nhận logout HTTP 204 và vào Sup thành công. Các ca trên có 0 GET trùng đồng thời và 0 mutation nghiệp vụ. [Trace](../../artifacts/v3-survey-scope-races.jsonl)

## P05–P08 — Mẫu runtime bổ sung và số GET P07

| Phạm vi | Kết quả |
|---|---|
| P05 catalog PM | Một mẫu giữ response HTTP 200 thật, rời form sang Dự án và quay lại. Một GET, 0 abort, 8 dự án. Dự án hiện đủ dữ liệu sau 179 ms tính từ lúc nhả response. [Trace](../../artifacts/v3-survey-shared-catalog.jsonl) |
| P06 Case | PM đọc đủ 8 scope, Sup đọc đủ 8 scope dự án và scope chưa phân công. HTTP 200, 6 Case duy nhất, cursor rỗng. Cả hai mở Case `035a38d1-ab95-42b0-b30b-5013356df5c8` và thấy 2 phản ánh. PM thấy 2 dòng matching và 2 trạng thái. |
| P07 gói Normal | Một mẫu mỗi role trên build mới. Mở lịch sử gói cùng dự án `99e3994c-353a-4363-8ffc-a40fe4c138e3`. PM 1.410 ms, Sup 2.449 ms, cùng trạng thái 0 lượt thi công và 0 cảnh báo. |
| P07 nhận chuyển | Fixture regression hai trang giảm từ 5 xuống 3 GET cho từng collection gói và hạng mục. Hai GET trang và một GET lifecycle. Từ chối mục sai nghĩa vụ trước khi đọc cursor kế. |
| P08 thông báo và profile | Một mẫu mỗi role. PM 357 ms với 24 chưa đọc trong 28 thông báo đã tải, Sup 358 ms với 0/0. Profile HTTP 200 ở cả hai role, chuyển sang profile phát sinh 0 GET catalog. |

Hai lượt trên preview cũ dừng tại locator form login. Lượt trên preview đã xác minh đọc dữ liệu Backend thật và phát sinh 0 lệnh ghi nghiệp vụ. Các mẫu đơn chỉ xác minh runtime cho fixture đã đọc. [Trace nghiệp vụ](../../artifacts/v3-office-fixture-reads.jsonl)

## P07 — Rời chi tiết nghiệm thu khi đang đọc

PM và Sup thử một lần mỗi role trên preview HTTPS local với Backend Ubuntu. Chromium giữ response thật HTTP 200 của `GET /projects/99e3994c-353a-4363-8ffc-a40fe4c138e3/repair-packages`. Chuyển sang Hồ sơ cá nhân phát sinh một abort sau 12 ms ở PM và 22 ms ở Sup. Mỗi lượt gửi đúng một GET gói trong cửa sổ đo, không gửi GET hạng mục sau khi response đã bị hủy. Số lệnh ghi nghiệp vụ bằng 0. Hai lượt đầu không đến bước đăng nhập vì proxy báo `EACCES` khi đọc WebSession. Các mẫu chỉ đo hủy request. [Trace](../../artifacts/v3-acceptance-abort-runtime.jsonl)

## P07/P08 — Fast Track, FIELD và Nhật ký

Mỗi role có một mẫu Playwright trên build Ubuntu qua preview HTTPS local, dự án `99e3994c-353a-4363-8ffc-a40fe4c138e3`. Mốc tính từ điều hướng đến khi kiểm được dữ liệu. Tổng số lệnh ghi nghiệp vụ bằng 0.

| Luồng | PM | Sup |
|---|---|---|
| Danh sách Fast Track | 7 hồ sơ, 8.623 ms | 6 hồ sơ, 7.068 ms |
| FIELD | 8 nhiệm vụ, chi tiết 2.716 ms | 8 nhiệm vụ, chi tiết 2.781 ms |
| Nhật ký | Đổi kỳ, mở sự kiện và đổi dự án trong 1.934 ms. Hai trang có 24 và 28 sự kiện, phạm vi PARTIAL. | Lượt đổi sang dự án đích chưa có response trình duyệt trong 16 giây. |

FIELD đối chiếu số dòng với HTTP 200 và xác minh cùng nhiệm vụ `9c0a83cd-c26a-42a3-baae-00d82c8d506e`, detail và history HTTP 200. Giảm GET chi tiết Fast Track nhận chuyển 2 → 1 có bằng chứng regression. Mẫu runtime PM nhận lifecycle HTTP 200 với 0 hạng mục nhận chuyển. Các mẫu đơn chưa đủ tính p50/p95 hay thay đổi độ trễ. [Trace](../../artifacts/v3-office-workflow-reads.jsonl)

## P08 — Nhật ký và lịch sử phân công

Lượt Nhật ký riêng trên preview HTTPS local dùng cùng hai scope đã đạt HTTP 200 cho ba lượt đọc cần thiết ở mỗi vai trò. PM mất 3.486 ms, Sup 3.259 ms cho chuỗi đổi kỳ, mở sự kiện và đổi dự án. Cả hai đọc 26/28 sự kiện và nhận coverage PARTIAL. Mỗi lượt có một request scope ban đầu bị hủy khi chuyển dự án. [Trace Nhật ký](../../artifacts/v3-audit-isolated.jsonl)

P08-A Sup. Regression dùng hai trang thành viên, xác minh chỉ giữ lịch sử của tài khoản đã chọn, gồm phân công đã kết thúc. Ca dữ liệu ngày asOf không nhất quán từ chối dùng lại lịch sử. Runtime PM xác minh 7 nhân sự và 0 GET /users ở màn này, mốc một mẫu 4.998 ms. Lượt Sup trên bản trước có 7/8 HTTP 200 cho các GET includeHistory. Các lượt bản mới dừng ở danh sách hoặc WebSession. Chưa có cặp A/B tin cậy cho số GET hoặc độ trễ lúc bấm lịch sử. Các lượt kiểm ghi nhận 0 lệnh ghi nghiệp vụ. [Trace Nhân sự](../../artifacts/v3-personnel-history.jsonl)

## P02/P07 — Làm mới danh mục gói sửa chữa

Regression theo cùng thứ tự đăng ký các query ghi 2 → 1 lượt đọc danh mục sau invalidation, 1 lượt đọc hạng mục và kết quả trạng thái mới. Chrome Playwright đối chiếu đúng HTML của preview Ubuntu. PM/Sup đọc Hộp thư trong 2.780/1.688 ms, với 8/9 GET Case trả HTTP 200. Lịch sử gói mở trong 862/898 ms và có 0 lượt thi công trên cả hai vai trò. Đây là mẫu đọc đơn, chưa đo invalidation sau lệnh ghi hoặc p50/p95. [Trace](../../artifacts/v3-repair-invalidation-runtime.jsonl)

## P07-D · Mở chi tiết nghiệm thu cùng gói trên PM và Sup

Playwright dùng hai build Ubuntu local qua HTTPS và cùng Backend. Project `12753989-6f39-4bb7-9c8e-47b651360c2f`, package `96ca4214-ddea-4abd-a456-61055d3cd33e`, một hạng mục Confirmed và một bản nộp hiện hành có PM ACCEPT.

| Vai trò | GET items sau click | Click đến nút hạng mục trước → sau | Danh sách trước → sau |
| --- | --- | --- | --- |
| PM Kênh Đông | 2 → 1 | 4.024 → 3.502 ms | 3.786 → 4.325 ms |
| Supervisor | 2 → 1 | 7.088 → 3.488 ms | 3.778 → 3.741 ms |

GET items sau sửa HTTP 200, correlation PM `a061a670-9d20-44bf-9869-fcd1ec0668c2`, Sup `a8085579-6b3c-4bf0-bb85-995ea57ebd90`. Một cặp mỗi role xác minh số GET và nội dung hiển thị. Cỡ mẫu chưa đủ kết luận p95 hoặc tốc độ danh sách. [Trace](../../artifacts/v3-acceptance-fixtures.jsonl)

## P07/T26 · Lịch sử Fast Track và bản nộp hiện hành

Cùng Backend, hai bản dựng HTTPS local và gói `d0c5d01f-952b-416e-ab0e-f60fffb08a7e` trong dự án `99e3994c-353a-4363-8ffc-a40fe4c138e3`. Hạng mục `be2d4650-d105-4072-a929-6b13fca89434`, nhiệm vụ `1ded905f-7f99-446b-bb04-810a2e44e91d`, bản nộp `6b4ab47b-b730-463e-8691-d18946f7f300`.

| Vai trò | GET lịch sử hạng mục | GET bản nộp hiện hành | Click đến nút hạng mục trước → sau | Click đến lịch sử sau |
| --- | --- | --- | --- | --- |
| PM | 2 → 1 | 2 → 1 | 3.504 → 4.017 ms | 4.368 ms |
| Sup | 2 → 1 | 2 → 1 | 3.485 → 3.513 ms | 3.718 ms |

Mỗi role có một cặp mẫu. Số GET giảm, mốc hiện nút hạng mục tăng trong cả hai mẫu. Sau bấm “Đọc lại”, hai endpoint đều trả HTTP 200 và cùng bản nộp vẫn hiển thị. Correlation lịch sử lúc mở PM `1195c2a5-3f25-41de-8553-45a6f27f678e`, Sup `51dd5f09-c5c5-466d-a28e-cbfd85689b00`. Không có lệnh ghi nghiệp vụ. [Trace](../../artifacts/v3-acceptance-fixtures.jsonl)

## P08/T28 · Lịch sử phân công Supervisor

Cùng 15 tài khoản. Mỗi lượt mở modal đọc tám danh sách phân công HTTP 200 với `includeHistory=true`. Sau khi bấm xem lịch sử, số GET bổ sung 8 → 0, thời gian hiển thị 934 → 56 ms và tổng thời gian kịch bản 5.267 → 4.751 ms. Một cặp mẫu đủ đối chiếu số GET. [Trace](../../artifacts/v3-personnel-history.jsonl)

## T25/T27 — Hồ sơ kết quả và kết nối lại

T25 dùng cùng hạng mục Fast Track của T26 trên preview Ubuntu local `8346a9a`. Mỗi role có 0 GET nội dung ảnh trước khi mở nhóm và ba GET ảnh HTTP 200 trong cả kịch bản. Ảnh trước thứ hai đọc đúng file sau khi chọn, đổi Blob URL và giải mã thành công. Correlation ảnh này ở PM `d5304ff5-9afc-4806-9c3a-7340fcc1c143`, Sup `c45a7ab3-4b4a-4ccd-9c2c-27fae8ec4c4e`. Kịch bản gồm phóng to, đổi ảnh và đối chiếu tham chiếu mất 18.948 ms PM và 17.681 ms Sup. Đây là thời gian toàn kịch bản từ lúc bấm mở và chỉ có một mẫu mỗi vai trò. Một lượt trước đó dừng ở bước hiển thị form login và được chạy lại trên preview mới cùng build.

T27 dùng dự án `12753989-6f39-4bb7-9c8e-47b651360c2f`. Thời gian từ khi kết nối lại đến response cùng scope và danh sách rỗng hợp lệ là 271 ms PM và 471 ms Sup. Correlation PM `87f7d80a-0aaa-4f2f-bca8-af975d59fb1a`, Sup `aec38246-5d1e-4caa-8a75-39863a98cfc5`. Bộ đo ghi được 0 response thiết bị hoàn tất trong khi ngắt kết nối. Hai kịch bản có 0 lệnh ghi nghiệp vụ. [Trace](../../artifacts/v3-acceptance-fixtures.jsonl)

## P08/T29 — Chi tiết tệp lưu trữ

Đối chiếu source và regression của đường mở tệp ghi nhận hai nơi khởi tạo cùng GET trước sửa và một nơi sau sửa. Test mới thất bại trên baseline và qua trên bản sửa. Regression phiên bản xác nhận ETag yếu hợp lệ khi đọc, `If-Match` mạnh khi ghi và trả 412 cho snapshot cũ. [Trace lần đầu](../../artifacts/v3-retention-file-runtime.jsonl)

Trên bản `af174df`, hai lượt thành công mỗi vai trò đọc đủ chín work-package, mở một đánh giá có 50 tệp, rồi mở tệp `5ed748b8-2180-4c40-90c8-00568bc584c5` thuộc dự án `12753989-6f39-4bb7-9c8e-47b651360c2f`. Form có một nghĩa vụ theo dữ liệu API và mỗi lượt có một GET chi tiết tệp HTTP 200. Mốc danh mục sẵn sàng của PM là 1.900–1.910 ms, của Sup là 1.403–1.414 ms. Mốc mở tệp đến khi form hiện là 381–383 ms và 384–402 ms tương ứng. Correlation mẫu GET tệp PM `c4a426a4-b78d-42d6-be5e-63913c9901c3`, Sup `643916a7-853a-4a73-a36b-a397118f25ed`. Chưa có phép đo runtime cho đường mở tệp trước bản dùng chung chi tiết. [Trace](../../artifacts/v3-retention-catalog-runtime.jsonl)

Thử giới hạn ba work-package đồng thời bằng tiện ích đọc hiện có. Test cục bộ đo đỉnh 8 → 3 và số GET chưa bắt đầu khi hủy là 0 → 5 trên danh mục tám dự án. Lượt thành công của biến thể đạt 2.411 ms PM và 1.906 ms Sup, chậm hơn khoảng 0,5 s ở cả hai vai trò. Lượt thứ hai của biến thể dừng tại bootstrap WebSession ở cả hai vai trò. Do chưa chứng minh được lợi ích runtime về độ ổn định, bỏ biến thể và giữ `af174df`. Mẫu giới hạn ba GET không được tính cho mã cuối. [Trace](../../artifacts/v3-retention-catalog-runtime.jsonl)

## P06/T24 — Hai phản ánh trong cùng Case

PM và Sup dùng Case `035a38d1-ab95-42b0-b30b-5013356df5c8` tại dự án `99e3994c-353a-4363-8ffc-a40fe4c138e3`. Mỗi vai trò giải mã hai ảnh 1.864 × 4.032, nhận hai GET nội dung HTTP 200 và tái sử dụng Blob URL tương ứng khi phóng to. GPS và người gửi khớp phản ánh đang chọn. Mẫu PM nhận hai dòng matching và một trạng thái tại mốc lấy mẫu. Số trạng thái cuối của mẫu này chưa được đo. Các lượt chẩn đoán trước đó gặp nút overlay bị che và lỗi truyền biến vào ngữ cảnh trình duyệt của runner. Lượt cuối dùng nút phóng to trực tiếp và truyền Blob URL làm đối số. [Trace](../../artifacts/v3-office-fixture-reads.jsonl)

## P08/P10 · Báo cáo, nghiên cứu và tải hồ sơ xuất

Playwright từ workspace đối chiếu HTML bản dựng `bb827e2` trên preview HTTPS `4552` nối Ubuntu. PM xác minh ba dataset và cùng một ID tuyến Kênh Đông `f7965cae-d717-4d30-b88d-6ff48dee1bb5` trong hai màn báo cáo. Khi mở Phân tích rủi ro, template đo ghi thêm một GET work-package 248 ms và một GET geometry HTTP 500, nên mẫu chưa xác nhận cache hit. Bốn danh mục export HTTP 200 không có bản ghi và đã hết trang. Năm danh mục khác trả 500 qua preview. Sup dừng tại WebSession HTTP 500. Có 0 lệnh ghi nghiệp vụ.

Regression T31 xác minh ba GET chia sẻ tín hiệu hủy. Khi hủy tại manifest, GET binary giảm từ một lượt dự kiến xuống không. Không có số đo byte hoặc heap cho tệp thật. Typecheck, Ubuntu build 23,18 s, regression 295/295 và diff check đạt. [Trace](../../artifacts/v3-reports-export-runtime.jsonl) · [Regression](../../tests/projectExportContent.test.mjs)

T32 trên tiến trình preview mới `4553`, fixture dự án `99e3994c-353a-4363-8ffc-a40fe4c138e3`. PM đối chiếu 7/7/7/7/7 bản ghi qua canonical/alias/Back/Forward/F5. Sup đối chiếu 6/6/6/6 rồi dừng ở F5. PM có độ rộng panel 1.632 px và 496 px tại viewport 1.920 px và 768 px, không tràn chiều ngang của trang ở hai kích thước. Không ghi nghiệp vụ. [Trace](../../artifacts/v3-reports-export-runtime.jsonl)

## T31–T36 · Phân tích rủi ro, Fast Track và vòng đời GIS

`953eca8` qua typecheck, Ubuntu build 28,17 s, regression 296/296 và diff check. Playwright dùng module trong workspace và TLS được xác minh. PM Kênh Đông nhận HTTP 200 từ danh mục export với 0 bản ghi đủ điều kiện, không còn trang, correlation `3aae12a9-da76-48bd-94b2-7befc340774b`. Sup cùng dự án giữ 2/2/2/2/2 hồ sơ trên canonical, alias, Back, Forward và F5. Cả hai lượt có 0 lệnh ghi nghiệp vụ. [Trace](../../artifacts/v3-reports-export-runtime.jsonl)

| Build · PM Kênh Đông | Canvas xuất hiện qua 5 vòng (ms) | Heap sau đóng và GC (MiB) | Listener sau đóng | GET cả phiên / abort / HTTP 500 |
| --- | --- | --- | --- | --- |
| `0d5dc23` | 899, 248, 347, 292, 286 | 11,57 / 12,58 / 13,50 / 13,72 / 13,34 | 300 / 311 / 316 / 328 / 317 | 186 / 28 / 5 |
| `953eca8` | 985, 310, 276, 256, 276 | 11,70 / 11,98 / 12,32 / 12,52 / 12,68 | 315 / 323 / 327 / 325 / 321 | 103 / 42 / 0 |

Giữ cùng dự án, role, Chromium, máy và Ubuntu qua hai preview cục bộ. Các cổng dùng origin riêng. Mỗi vòng có 1 canvas khi mở, 0 khi rời và 1 worker quan sát được trong CDP. Bảng chỉ đo vòng đời canvas, có hoạt động Dashboard và background xen giữa. Các lượt Fast Track của hai build hoàn tất khác nhau. Tỷ lệ lỗi và khối lượng dữ liệu khác nhau nên số GET, abort và heap chưa đủ kết luận hiệu năng nghiệp vụ hay leak. Các lượt Sup visual/GIS và lượt thử bổ sung Fast Track PM baseline dừng ở WebSession chờ quá 16 s, không nhận HTTP response. [Trace](../../artifacts/v3-t33-t36/runtime.jsonl) · [Ảnh đối chiếu](../../artifacts/v3-t33-t36/pm-alignment-pair.jpg)

P04 trên `8cf8e10`. Typecheck, Ubuntu build 25,35 s, 296/296 regression và diff check đạt. Regression tái hiện thiếu tín hiệu hủy trên bản trước rồi qua trên bản sửa. Hai lượt A/B Playwright dừng tại WebSession trước lượt GET geometry cần đo. Probe sau đó qua preview HTTP 500 thiếu correlation ID, qua Ubuntu trực tiếp `ECONNRESET`. Chưa có số GET, abort hay thời gian sẵn sàng nghiệp vụ A/B cho riêng bản sửa này. [Trace](../../artifacts/v3-confirmed-geometry-runtime.jsonl) · [Build](../../artifacts/v3-confirmed-geometry-build.txt)
