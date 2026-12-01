# AI-PERF · PM trên fixture 252 phát hiện

Production Ubuntu, Chrome `158.0.8127.37`, tắt cache, cùng project/dataset/work/job/attempt và tệp nguồn. Baseline cổng 4214 và bản `deaebba` cổng 4218, mỗi bản năm lượt quan sát 120 giây. Revision Backend chưa có bằng chứng độc lập. Hai lượt baseline có mốc hiển thị, ba lượt còn lại báo lỗi danh sách. Vì vậy chỉ có hai cặp cùng có dữ liệu hiển thị.

| Mốc | Baseline | `deaebba` |
| --- | --- | --- |
| 10 phát hiện đầu, trung vị (khoảng) | 58,12 s (56,69–59,55), 2/5 | 4,57 s (4,26–4,72), 5/5 |
| Khung video đầu không bị ảnh tĩnh che | 63,96 s (61,45–66,48), 2/5 | 10,31 s (8,58–11,44), 5/5 |
| Danh sách đủ 252 mục | 58,12 s (56,69–59,55), 2/5 | 74,17 s (72,87–74,95), 5/5 |
| GET trước mốc 10 mục / cả lượt | 265 / 275 ở hai lượt đạt mốc | 9–11 / 42–45 |
| GET candidate | 252 ở hai lượt đạt mốc | 1–2 |
| Seek do runner yêu cầu, trung vị (khoảng) | 14,34 s (13,04–15,65), 2/5 | 5,60 s (3,43–12,76), 5/5 |

Video bắt đầu gửi GET từ 4,25–4,84 s. Danh sách append 10 mục theo thứ tự server, trang cuối có hai mục. Cửa sổ 2 giây cho mỗi trang nhẹ khi bộ đệm thiếu được chọn sau khi mức 4 giây chỉ đạt 250/252 mục ở bốn lượt và có một lượt timeout sau 70 mục. Ảnh và chi tiết candidate vẫn theo nhu cầu. Bài kiểm viewport xác nhận tự chọn phát hiện đầu giữ phát video, seek chủ động được giữ, và overlay dùng mốc frame chính xác.

Năm lượt current có 30–35 sự kiện `waiting` và 27–32 dropped frames trên 249–296 frame được báo theo lượt. Mốc seek được tạo bằng gán `currentTime` trong runner, kèm thao tác Play và hỗ trợ native play lúc metadata. Mốc khung dùng `requestVideoFrameCallback` và kiểm ảnh tĩnh che video. Các lượt đo khác nhau về thời gian thực sự phát video, nên số lần chờ và frame rơi còn cần đối chiếu theo cùng thời lượng phát. Heap JS quan sát ở current là 14,4–18,3 MB. React commit, đỉnh bộ nhớ toàn trình duyệt và số byte đang truyền dở chưa đo được.

Range `0-0` trả 206 với `Content-Range: bytes 0-0/837890547`, `video/mp4`, TTFB 981 ms. Khoảng ngoài cuối tệp trả 416. Nguồn AVC 1920×1080 khoảng 35 Mbps có `moov` nằm sau `mdat`, tại byte 837846449. Cần Backend/Storage đo throughput và đánh giá rendition hoặc Fast Start có ánh xạ chính xác tới mốc frame nguồn. Bộ đọc FE tiếp tục dùng dữ liệu candidate thật cho timestamp, bbox và quyết định. Projection hiện tại chỉ có ID, loại và confidence, nên timeline, auto-pause và thống kê toàn job cần thêm dữ liệu đã xác minh.

Log [baseline](../artifacts/roadguard-ai-perf/baseline-ui252.jsonl), [4 giây](../artifacts/roadguard-ai-perf/current-grace-ui252.jsonl), [2 giây](../artifacts/roadguard-ai-perf/current-2s-ui252.jsonl) và [Range](../artifacts/roadguard-ai-perf/media-audit.json).

Trên preview 4220, deep link ngoài trang đầu hiển thị hành động của phát hiện được chọn sau 4,45 giây. Trình duyệt đọc candidate đích trước các candidate khác, ghim phát hiện trong khi danh sách còn tải và gửi hai GET candidate trong cả lượt kiểm. Nút Phát tạo sự kiện `playing` và khung video thật. Nút Tiến 5 giây tạo sự kiện `seeked` tại 104,03 giây. Sau khi chọn phát hiện khác, giao diện hiển thị GPS drone từ nguồn. Kết quả thuộc một lượt PM, với hai thao tác phát và tua qua nút của ứng dụng. [Log](../artifacts/roadguard-ai-perf/ui-acceptance.jsonl) · [Ảnh](../artifacts/roadguard-ai-perf/pm-review-ui.jpg)

### Phát qua nút của ứng dụng trong cửa sổ 30 giây

Cùng tài khoản PM, deep link, video nguồn và Chrome. Đồng hồ bắt đầu khi đã có cả sự kiện `playing` lẫn khung video thật. Một cặp giữa hai build đã có progressive loading `9b9b502` (4220) và `1bb19f0` (4223).

| Mốc | 4220 | 4223 |
| --- | --- | --- |
| Deep link sẵn sàng | 4,78 s | 4,64 s |
| Thời gian media tiến trong cửa sổ | 3,39 s | 5,20 s |
| Số lần chờ bộ đệm | 11 | 15 |
| Tổng thời gian chờ bộ đệm | 26,60 s | 24,81 s |
| Frame rơi / frame Chrome báo | 11/86 | 15/130 |
| Mốc media sau khi dùng nút Tiến 5 giây | 107,38 s | 109,21 s |
| GET candidate | 2 | 2 |

Cả hai lượt ghi được `seeked`. Lượt 4220 hiện lỗi tải GPS drone. Lượt 4223 hiện tọa độ GPS nguồn. Hai build dành hơn 82% cửa sổ chờ bộ đệm. Cần thêm cặp để phân biệt dao động nguồn với ảnh hưởng của thay đổi FE. [JSONL](../artifacts/roadguard-ai-perf/ui-acceptance.jsonl)
