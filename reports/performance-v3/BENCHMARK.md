# Benchmark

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
