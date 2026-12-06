# Đối chứng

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
