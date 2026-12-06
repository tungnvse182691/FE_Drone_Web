# Benchmark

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
