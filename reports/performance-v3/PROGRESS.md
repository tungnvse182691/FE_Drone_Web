# Progress

| Phase | Trạng thái | Phần đã thực hiện | NEXT |
| --- | --- | --- | --- |
| P00 | IN_PROGRESS | Pin 2 repo, path/index inventory, API graph ban đầu, đọc source đối chứng, 1 lượt AI bị 404 | Hoàn thiện inventory màn hình con và baseline PM/Sup. Dò fixture hiện hành |
| P01-A | TARGET_NOT_MET | Limit 100 xác minh qua Sup. Danh sách đủ 156 trong 5/5 lượt, T2 p50 20,87 → 5,85 s, 16 → 2 GET. Build và 217 regression test đã qua | Đo đủ 252 trong scope PM/Sup được cấp |
| P01-B | IMPLEMENTED_UNVERIFIED | Danh sách đọc tiếp khi video đệm. Trang trùng ID được báo lỗi trước khi cập nhật danh sách. Build (gồm typecheck) và 216 regression test đã qua | Đo T2, thời gian đệm và seek trên fixture hiện hành |
| P01-C | TARGET_NOT_MET | Tải chi tiết cả job, ưu tiên mục đang chọn và mục thấy trên danh sách. Sup 156/156 trong 49,14 s (1 lượt). Build và 218 regression test đã qua | Đo thêm T4, video và PM current decision với fixture được cấp |
| P01-D | NOT_STARTED | | Tách facts và state theo scope. Giữ current decision PM và ranh giới Sup |
| P01-E | AUDITED | GET preview và telemetry Sup đều 200 trên job 156. Preview READY | Xác minh Range và ánh xạ frame/timestamp trước khi dùng preview trong AI |
| P01-F | IN_PROGRESS | Đọc task/dataset song song từ `2089138`. Query cùng scope được màn khảo sát chuẩn bị khi hover/focus và màn thẩm định dùng chung. Test xác nhận chia sẻ in-flight và bỏ phản hồi sau đổi auth epoch. | Đo click PM khi có fixture. Reuse work/list/facts theo phiên bản, và xác minh giới hạn prefetch toàn job. |
| P01-G/H | NOT_STARTED | | Kiểm luồng quyết định PM trên fixture được cấp và chạy lại benchmark đủ T1–T6 |
| P02–P11 | NOT_STARTED | | Thực hiện theo Master sau checkpoint AI |
