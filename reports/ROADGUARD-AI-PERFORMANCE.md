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

### Năm cặp lặp cùng cửa sổ phát

Các cặp `r06-profiling-pm-1` đến `-5` dùng cùng đường dẫn, nguồn, thao tác UI và cửa sổ 30 giây. Hai build đều đã tải tăng dần các phát hiện. Số trong ngoặc là khoảng quan sát.

| Mốc | `9b9b502` (4220) | `1bb19f0` (4223) |
| --- | ---: | ---: |
| Phát hiện từ deep link sẵn sàng | 4,51 s (4,31–4,67) | 4,38 s (4,33–4,81) |
| Khung video đầu nhìn thấy | 10,18 s (9,98–11,54) | 9,93 s (9,50–11,32) |
| Chờ bộ đệm | 22,30 s (16,84–24,51) | 20,06 s (19,27–25,78) |
| Thời gian media tiến | 7,72 s (5,50–13,16) | 9,95 s (4,22–10,72) |
| Từ nút Tiến 5 giây đến `seeked` | 2,85 s (2,36–4,18) | 6,20 s (1,93–6,97) |
| Tỷ lệ frame rơi trên tổng frame Chrome báo | 10,75% (7,23–11,94) | 8,57% (8,26–12,15) |
| React root commits | 68 (55–88) | 78 (51–82) |
| Heap JS cao nhất trong các lần lấy mẫu | 13,68 MB (13,33–14,18) | 13,53 MB (13,29–13,82) |

Mỗi lượt có hai GET candidate, hiện GPS nguồn và hoàn tất cửa sổ phát, với 0 long task được ghi. Tua chậm hơn ở 4/5 cặp. Các lượt bắt đầu tua ở vị trí media khác nhau sau cửa sổ phát và hai build có nhiều thay đổi. Cần thử ở cùng vị trí media và ghi Range, TTFB, byte đầu tiên và khung trình bày sau seek để khoanh nguyên nhân. [Mẫu theo cặp](../artifacts/roadguard-ai-perf/ui-acceptance.jsonl)

Cặp truy nguyên `r06-fixed-seek-pm-1` bấm nút Tiến 5 giây khi video đang dừng tại 100 s. Cả hai bản đạt 105 s, khung trình bày ở 104,979875 s và gửi cùng Range `bytes=454230016-`, HTTP 206. Thời gian tới byte đầu từ lúc khởi tạo request là 741 → 735 ms. Thời gian từ nút bấm tới khung là 3,63 → 13,96 s và tới `seeked` là 4,08 → 15,49 s. Lượt mới còn có một Range trước cú bấm chờ phản hồi 15,78 s. Hai lượt nhận khoảng 5,96 và 5,95 MB dữ liệu của Range đích trong cửa sổ quan sát. Chênh lệch sau byte đầu cần thêm mẫu và mốc truyền từng chunk để tách thông lượng khỏi giải mã/lập lịch trình duyệt. [Mẫu Range theo thời điểm](../artifacts/roadguard-ai-perf/ui-acceptance.jsonl)

### Mốc truyền và hiển thị khi tua 100 → 105 giây

Ba cặp bổ sung `r06-fixed-seek-pm-2` đến `-4` luân phiên thứ tự build. Sáu lượt đều cần nạp đoạn đích, dùng cùng Range `bytes=454230016-`, nhận 206 và hiện khung tại 104,979875 s. Byte đầu và mốc 4 MiB tính từ lúc gửi Range. Mốc đệm đủ đến 105 s và mốc khung tính từ lúc bấm nút.

| Cặp | Byte đầu 4220 → 4223 | Nhận 4 MiB | Đệm đủ | Hiện khung |
| --- | ---: | ---: | ---: | ---: |
| 2 | 731 → 712 ms | 3,19 → 2,64 s | 3,15 → 2,61 s | 3,80 → 3,03 s |
| 3 | 705 → 732 ms | 6,07 → 5,52 s | 5,90 → 5,30 s | 7,20 → 8,36 s |
| 4 | 742 → 748 ms | 12,54 → 3,07 s | 12,30 → 3,05 s | 14,13 → 3,62 s |

Trong sáu lượt có mốc chunk, thời gian đến 4 MiB dao động 2,64–12,54 s dù byte đầu chỉ dao động 705–748 ms. Sau khi video báo đã đệm đến đích, còn 0,42–3,05 s đến khi Chrome đưa khung ra. Lượt chậm nhất của mỗi build xuất hiện ở các cặp khác nhau. Trace xác định hai khoảng chờ, còn thiếu timing từ proxy/Storage và phép đo decoder để quy toàn bộ chênh lệch cho một thành phần. Chưa xác lập hồi quy seek riêng của FE. [Log từng lượt](../artifacts/roadguard-ai-perf/ui-acceptance.jsonl)

Cặp `r06-fixed-seek-pm-5` bổ sung cùng vị trí 100 → 105 s và cùng Range `bytes=454230016-`, HTTP 206. Byte đầu 4220 → 4223 là 685 → 791 ms. Nhận 4 MiB là 2,65 → 11,71 s, đệm đủ tới đích là 2,60 → 11,50 s. Khung tại 104,979875 s sau 3,14 → 14,12 s và `seeked` sau 3,45 → 16,68 s. Cả hai lượt ưu tiên đúng candidate deep link và không đổi nghiệp vụ. Khoảng sau byte đầu tiếp tục dao động lớn, nên chưa kết luận hồi quy FE hoặc nguyên nhân Storage.

Cặp `r06-fixed-seek-pm-6` lặp lại cùng vị trí 100 → 105 s trên 4225/4226. Cả hai phản hồi HTTP 206 với Range `bytes=454230016-` và cùng `Content-Range`. Baseline nhận 4 MiB sau 12,769 s, hiện khung sau 14,901 s và đủ đệm tới mốc sau 15,958 s. Current nhận 4 MiB sau 10,189 s, hiện khung sau 11,541 s và đủ đệm tới mốc sau 12,816 s. Current nhanh hơn 2,580 s ở mốc 4 MiB, 3,360 s ở khung và 3,142 s ở mốc đệm trong cặp này. Candidate deep link vẫn được ưu tiên, không có thay đổi nghiệp vụ. Cặp này không tái hiện hướng chậm hơn của cặp 5. Khoảng sau byte đầu tiếp tục dao động giữa các lượt, nên cần đo proxy/Storage và decoder trước khi quy kết hồi quy FE. [Log](../artifacts/roadguard-ai-perf/ui-acceptance.jsonl)

### Đo đường truyền 4 MiB tại vị trí tua

Năm GET tuần tự qua WebSession PM trên preview Ubuntu 4227, bỏ cache HTTP phía trình duyệt. Cả năm trả 206, `Content-Range: bytes 454230016-458424319/837890547`, cùng ETag và đủ 4.194.304 byte ở cả hai đồng hồ. Ghép theo `x-correlation-id`. Điểm đầu của mỗi đồng hồ là lúc gửi yêu cầu ở lớp tương ứng.

| Lượt | Đến chunk đầu tại proxy / browser | Chunk đầu đến hết 4 MiB tại proxy / browser |
| --- | ---: | ---: |
| 1 | 835 / 842 ms | 31.828 / 31.831 ms |
| 2 | 805 / 815 ms | 17.371 / 17.377 ms |
| 3 | 855 / 864 ms | 27.474 / 27.476 ms |
| 4 | 858 / 868 ms | 29.732 / 29.737 ms |
| 5 | 825 / 831 ms | 22.756 / 22.760 ms |

Khoảng truyền sau chunk đầu tại điểm nhận của proxy là 17,37–31,83 s, tương đương 1,05–1,93 Mbps cho đoạn này. Hai khoảng đo tại proxy và trình duyệt chênh 2–6 ms. Độ trễ truyền xuất hiện ngay trên đường upstream của Vite. Mốc proxy gộp mạng, Backend và Storage. Phép đo dùng Range có giới hạn cuối qua `fetch`, nằm tại cùng offset với phép tua qua `<video>` vốn gửi Range mở. Cần trace decoder và khung trình bày để lượng hóa phần sau khi Chrome có dữ liệu đích. [Năm mẫu và correlation ID](../artifacts/roadguard-ai-perf/range-delivery.jsonl)
