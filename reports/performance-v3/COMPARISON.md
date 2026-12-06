# Đối chứng

`9fd9b22` ↔ `dbf15ab` có thêm một cặp đo Dashboard PM → Gói sửa chữa với cùng role, dữ liệu và HTTPS origin. Tổng 7957 → 6730 ms. Đối chứng với repo Supervisor vẫn còn mở ở mốc đầy đủ dữ liệu. [Benchmark](BENCHMARK.md)

Dashboard PM `d01b1d9` ↔ `9fd9b22` đã đối chứng qua cùng HTTPS preview/pool, cùng role và 8 dự án. T2 p50 (2 lượt mỗi build) 5.193 → 4.431 ms, số GET items 8 → 3; mốc Gói sửa chữa sau click 1.528 → 2.398 ms. Đây là hai SHA FE_Drone_Web, chưa phải so sánh runtime với repo Supervisor đối chứng. Giữ cả mốc đích và mốc Dashboard để đánh giá sự đánh đổi. [Benchmark](BENCHMARK.md)

## Local proxy và production

FE tại `e21cd4e` dùng Vite 6.4.3. Khi thiếu `agent`, thư viện proxy dùng `agent: false` và thêm `Connection: close`. Repo đối chứng `916e665` ở `tools/supervisor-server.mjs` truyền HTTPS Agent có `keepAlive` vào Vite preview. Trên Vercel, repo đối chứng dùng handler gọi `fetch`, còn FE RoadGuard tiếp tục rewrite trực tiếp tới Ubuntu theo `vercel.json`. Kết quả A/B transport áp dụng cho proxy Vite mode Ubuntu. [Benchmark](BENCHMARK.md)

Hai phép đo Dashboard và chi tiết dự án Sup đối chiếu hai SHA của FE_Drone_Web cùng dữ liệu. Chưa có phép đo hai mốc này trên repo Sup đối chứng. Xem [Benchmark](BENCHMARK.md).

- FE baseline `0d5dc235e253157854b8262f80d8de9c705d89d9`. Master tham chiếu FE `0080d1f`.
- Repo Sup pin `916e6659fefff76415f408d332d78979400e36a4`. HEAD clone ngoài workspace `9e9bf44fd32a7a8585bcb076cbae19a4b4d91f24`. Diff Analysis/Core/Workspace có thay đổi player, session, navigation và layout shell. Runtime chạy từ git archive của bản pin.
- Analysis bản pin dùng trang 50, cache candidate theo ID trong màn và tối đa 12 worker cho trang hiện hành. Workspace tách route bằng lazy import. Agenda khởi tạo độc lập kế hoạch, khảo sát, FIELD, sửa chữa và tuyến theo dự án.
- FE baseline dùng trang 10 và chờ 2 giây khi video đang đệm. FE hiện dùng trang 100, đọc hết job và xác minh quyết định PM qua current decision.
- Bản pin build thành công và chạy với preview read-only trên localhost:4178, cùng upstream Ubuntu và job Sup 156. Một lượt chuyển hash sau login hiển thị đủ 50 dòng trong 2,78 s. Lượt đó gọi một GET detections tại offset 0 với limit 50 và phát sinh 51 GET candidate gồm 48 HTTP 200 và 3 HTTP 500. Lượt thử đầu bấm khi nút login còn disabled nên chưa phát POST. Trace đã rút gọn tại `%TEMP%/roadguard-v3-reference-runtime.jsonl`.
- Chưa có đối chứng cùng mốc điều hướng, cùng khối lượng và đủ số mẫu để kết luận. Cần đo 50/50, 156/156, chi tiết/decision đầy đủ và media riêng.

- Checkpoint `f43ebc8` đo Back đủ 156 hàng với 0 GET page trên bốn lượt thành công. Ca này khác lần mở 50 hàng của repo pin. Đối chứng dữ liệu ngang nhau và đủ mẫu còn mở. Xem [Benchmark](BENCHMARK.md).
Phép đo chi tiết TASK sử dụng hai bản dựng FE_Drone_Web `bc65740` và `4d9e12c`. Phép đo cùng TASK trên repo đối chứng còn mở. Xem [Benchmark](BENCHMARK.md).

Các phép đo P06-A và P07-A so sánh hai thứ tự đọc của FE_Drone_Web trên cùng fixture Sup. Đối chứng P06/P07 với repository Sup còn thiếu fixture tương đương và mốc sẵn sàng trên giao diện. Xem [Benchmark](BENCHMARK.md).

P07-B giữ cả sáu lượt đối chứng HTTP giữa hai thứ tự đọc của FE_Drone_Web. Defect 403 chặn mốc sẵn sàng dùng chung trên fixture Sup đã dò. Xem [Benchmark](BENCHMARK.md).

## P01 · Cùng role, video, attempt và 50 ID đầu

Lượt Chrome Sup đã đối chiếu digest của fixture, attempt, source và 50 ID đầu giữa FE và pin `916e665`. Thứ tự click chung theo ordinal API là 25, 0, 49. T4 từ DOM click đến hiển thị đối tượng được chọn là **19,0 / 21,9 / 23,4 ms** trên FE và **10,3 / 12,4 / 8,9 ms** trên bản đối chứng. Mỗi ứng dụng phát sinh 0 GET facts/decision lại cho ba lựa chọn. Mốc player ghép thời điểm khung hình thật với đúng bbox là **5254,5 / 2279,2 / chưa xác minh trong 12 giây** trên FE (source), **725,4 / 1416 / 1243,3 ms** trên đối chứng (preview). Hai ứng dụng dùng hai representation của cùng video.

Ở hai ordinal bổ sung 78 và 155 của danh sách đầy đủ trên FE, T4 là 24,8 và 116 ms. Mốc frame+bbox là chưa xác minh trong 12 giây và 255 ms. Trace chỉ có một cặp. Host, HTTP cache, role và fixture trùng. FE mở bằng document deep link, đối chứng bằng hash route. FE kiểm đủ facts của 49/50 trong nhóm chung theo điều kiện của runner, đối chứng 50/50. Chi phí hàng đợi 156 và 50 khác nhau. Cần nhiều mẫu tương đương để kết luận. [Runner](../../tools/benchmark-v3-ai-selection.mjs)

Trên FE sau `5ddc8c0`, năm lượt chọn Sup đều khớp frame và bbox trên nguồn gốc. Ba mốc của 50 ID chung có thời gian 2.811 / 1.569 / 2.634 ms. Build đối chứng dùng preview, có một cặp được đo. Mốc đủ 252 của PM là 165.730 ms. Chưa có mốc đối chứng xử lý đủ 252 current decision PM. [Mẫu runtime](runtime-samples.jsonl)

Lượt bổ sung trên `2161bb1` dùng PM Kênh Đông. Lượt đọc AI thứ ba đủ 252 ID sau ba trang và cần retry hai mục chi tiết. T4 từ click đến hiển thị đúng mã sau khi đọc đủ là 16–62 ms trong bốn lượt chọn. Các mẫu này ghi riêng khỏi cặp đối chứng Sup 50 mục. [Benchmark](BENCHMARK.md)

Sau `9edd02c`, chưa có cặp benchmark PM/Sup video hợp lệ để đối chứng repo tham chiếu. Hai lượt PM mới timeout. Mốc 252 đủ 34,856 s vẫn là mẫu thành công trước sửa. Các ca regression của player đã đạt. [Benchmark](BENCHMARK.md)

## Follow-up 06/12/2026

Không có cặp benchmark mới cùng điều kiện đủ 252: PM session 200 nhưng runtime dừng trước khi danh sách mount. Số đo 34,856 s trước đó tiếp tục là mốc hoàn chỉnh; 252 GET facts còn cần khoảng 50,4 facts/s để đạt 5 s, chưa tính discovery và xử lý. Không tăng cap hoặc thay đổi nghiệp vụ chỉ dựa trên mẫu timeout. Dashboard Sup có mẫu T1 2247 ms, chưa đủ T2 để kết luận so với repo đối chứng.

P04: lần này sửa GET CRS lặp đã tái hiện trực tiếp trên hook hiện tại. Chưa có mẫu A/B tương đương từ repository đối chứng cho chuyển bản nháp CRS. Không quy đổi số GET giảm thành số giây cải thiện trên mạng thật.

P05: kiểm chứng waterfall và GET trùng trong reader hiện tại. Mẫu Sup 809 ms là một lượt riêng cùng Backend Ubuntu, chưa có cặp đủ điều kiện để so hiệu năng với baseline hoặc repository đối chứng.


- P06 matching: bỏ chờ tuần tự giữa các GET độc lập trong cùng Case. Regression xác minh thứ tự và lỗi theo nguồn. Chưa có cặp đo cùng fixture nhiều phản ánh giữa hai bản FE hoặc với repo đối chứng.

P07 đã đối chiếu hai bản FE trên cùng fixture với PM/Sup. Mỗi lần mở lượt thi công giảm một GET. Chưa có cặp tương đương với repo tham chiếu. [Benchmark](BENCHMARK.md)

P08 đã đối chứng hai bản FE trên cùng danh mục Sup. GET dư sau khi chuyển từ Research sang RPT-09 giảm một. Chưa có mẫu cùng nghiệp vụ từ repo đối chứng. [Benchmark](BENCHMARK.md)

P10 bổ sung phép kiểm vòng đời GET của hồ sơ nghĩa vụ trong FE_Drone_Web. Môi trường hai vai trò chưa có cùng nghĩa vụ nhận chuyển có ảnh để so A/B hoặc đối chiếu repository. Các mốc WebSession ẩn danh đo transport, không tính vào số liệu sẵn sàng nghiệp vụ.

P08/P09 đã đối chiếu regression modal hồ sơ giữa hai bản FE khi GET nền còn chờ. Lượt Chrome trên dữ liệu thật bị reset trước TLS nên chưa đủ mẫu đối chứng để tính thời gian modal. Kết quả AI mới nhận 100 hàng của job 252. Chưa có cặp đủ khối lượng cho Full Data Ready. [Benchmark](BENCHMARK.md)

P04/P10 đã tái hiện việc các GET cũ thiếu tín hiệu hủy trên bản trước bằng regression. Bản sau ghi nhận hủy đúng hai endpoint trong Playwright Sup. Chưa có mẫu đối chứng cùng thao tác từ repo tham chiếu.

P05/P09: regression trước/sau xác minh 0 → 1 GET cho danh sách PLAN khi lượt tải nền đang chờ. Playwright trên hai vai trò xác nhận cùng 21 ID và 0 GET danh mục/PLAN/TASK khi quay lại. Hiện có một mẫu mỗi vai trò trên bản sau. [Benchmark](BENCHMARK.md)

P06 xác minh thao tác ảnh thật trên cả hai vai trò. Chưa có mẫu ảnh tương đương từ repo đối chứng. P07 kiểm trước/sau trên cùng gói một item. Regression tái hiện đường đọc nhiều item và xác nhận giới hạn hai GET. Chưa có benchmark runtime nhiều item cùng dữ liệu. [Benchmark](BENCHMARK.md)

P08 đối chứng hai bản FE cho reuse giữa Báo cáo và Phân tích rủi ro ở regression. Một lượt Chrome bản trước hoàn tất dữ liệu tuyến ở Báo cáo. Các lượt chuyển màn hoặc mở Báo cáo bản sau chưa đủ dữ liệu đối chứng do lỗi kết nối. [Benchmark](BENCHMARK.md)

## P05 — Đọc đúng nguồn cho hạn bảo hành

So với `af3ca62`, form FE_Drone_Web bỏ ba GET phục vụ ngữ cảnh tổng hợp của màn Dự án. Cặp runtime dùng chung Backend và cùng giá trị hạn. So với `830cf47`, dùng lại một response work-package giảm thêm một GET theo dự án, giữ cùng hạn và số lựa chọn. Chưa có phép đo tương ứng trên repo đối chứng cho form này. [Benchmark](BENCHMARK.md)

## P07 — Hồ sơ nhận chuyển

So với `f48a40a`, regression cùng bộ dữ liệu và cursor giảm 5 → 3 GET cho mỗi collection hai trang. Đối chứng runtime chỉ có gói thuộc dự án hiện hành. Chưa có cặp runtime hồ sơ nhận chuyển hoặc mẫu tương đương từ repo tham chiếu. [Benchmark](BENCHMARK.md)

P07/T26 xác minh hủy chi tiết trên preview FE_Drone_Web với dữ liệu thật cho PM/Sup. Regression đối chiếu luồng trả lịch sử muộn. Chưa có mẫu thời gian mở đầy đủ hồ sơ nghiệm thu cùng fixture trên repo tham chiếu. [Benchmark](BENCHMARK.md)

P07/T25 xác minh 2 → 1 GET detail cho hạng mục Fast Track nhận chuyển bằng cùng fixture regression. PM/Sup có mẫu Playwright đọc Fast Track và FIELD trên FE_Drone_Web. Phép đối chứng repo tham chiếu còn thiếu fixture nhận chuyển có Crew khớp và cùng quyền đọc. [Benchmark](BENCHMARK.md)

P08-A xác minh đường dùng lại lịch sử phân công bằng regression hai trang. Chưa có số đo A/B hợp lệ khi bấm xem lịch sử trên Sup, còn thiếu cặp cùng fixture từ repo đối chứng. [Benchmark](BENCHMARK.md)

P02 · So với `12e2daa`, test cùng trường hợp hai consumer quan sát giảm 2 → 1 lượt gọi reader danh mục sau invalidation. Phép đo Playwright chỉ đọc, chưa có cặp A/B của lệnh ghi và repo đối chứng. [Benchmark](BENCHMARK.md)

P07-D/T26 · So sánh nội bộ FE_Drone_Web trước/sau trên cùng hạng mục đã xác nhận ghi nhận giảm 2 → 1 GET items cho mỗi vai trò. Ca này chưa có cặp đo từ repo đối chứng. [Benchmark](BENCHMARK.md)

P07/T26 và P08/T28 đã có đối chứng nội bộ trên hai bản dựng local dùng cùng Backend và dữ liệu. Fast Track giảm hai GET mỗi role trong lượt mở. Lịch sử phân công Sup giảm tám GET khi mở phần lịch sử. Cả hai ca còn thiếu cặp runtime tương đương của repo tham chiếu. [Benchmark](BENCHMARK.md)

T25/T27 có bằng chứng chức năng từ cùng build local và cùng Backend trên PM/Sup. Các mốc toàn kịch bản còn thiếu mẫu cùng fixture ở baseline và repo đối chứng. [Benchmark](BENCHMARK.md)

P08/T29. So với `946df46`, form căn cứ dùng response của chi tiết tệp thay cho GET riêng lúc mount. `af174df` dùng một GET cho cùng tệp thật ở PM và Sup qua hai lượt mỗi vai trò. Còn thiếu cặp runtime trước bản sửa và repo đối chứng. Biến thể giới hạn work-package được đo và bỏ vì tăng thời gian sẵn sàng trong các mẫu thành công. [Benchmark](BENCHMARK.md)

P06/T24. Kiểm cả hai phản ánh trên cùng Case bằng PM/Sup, có kích thước ảnh giải mã, GPS, người gửi và Blob URL. Đây là nghiệm thu chức năng một mẫu mỗi vai trò. [Benchmark](BENCHMARK.md)

P08/P10 · So với `d286cfd`, `bb827e2` truyền tín hiệu hủy đến GET nội dung của hai luồng xuất đã đo bằng regression. Ca hủy tại manifest của bản trước vẫn khởi tạo GET binary. Bản mới dừng tại bước này. Còn thiếu cặp runtime tải cùng tệp thật trên hai bản và repo đối chứng. [Benchmark](BENCHMARK.md)

T33/T36. Cặp ảnh Tim tuyến PM dùng baseline `0d5dc23` và `953eca8` với cùng dự án Kênh Đông và hai viewport. Baseline có lỗi đọc khi chụp. Hai bản cùng giữ canvas và sidebar công cụ. Các ảnh và số đo sau GC mô tả trạng thái từng lượt. Cần dữ liệu map đã sẵn sàng tương đương trên hai bản trước khi kết luận về visual regression hoặc heap. [Benchmark](BENCHMARK.md) · [Ảnh đối chiếu](../../artifacts/v3-t33-t36/pm-alignment-pair.jpg)

P04 · Regression bản trước không cung cấp AbortSignal cho reader geometry của Tim tuyến. `8cf8e10` hủy request khi vòng đời kết thúc và giữ chỉ số attempt để loại response muộn. Cặp Playwright dự kiến đọc cùng tuyến, phiên bản và dự án Kênh Đông. Cả hai lượt dừng trước route do WebSession nên chưa đo được chênh lệch runtime. [Benchmark](BENCHMARK.md)
