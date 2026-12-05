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
