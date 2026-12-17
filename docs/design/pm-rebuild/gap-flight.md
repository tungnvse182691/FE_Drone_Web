# D2 · Chuyến bay và thẩm định AI

Đối chiếu tĩnh trên FE `goatH` tại `d6d10b1`. Nguồn nghiệp vụ là News ngày 17/12, bản Web PM13 14:19 và ZIP (`openapi.pm13.json`, `ui-flow.yaml`), cập nhật Web 16:05 cùng B08/B09 và B6.1 được dẫn chiếu. HTML B là chuẩn trình bày và thao tác.

| Màn / bước | Khác biệt và ảnh hưởng | Điểm cần chốt |
|---|---|---|
| W32 · Chọn thiết bị trước khi giao | D2 ghi chọn drone. B6.1 bước 2 quy định PM không chọn thiết bị trong `POST /api/v1/projects/{projectId}/drone-missions`. W33/W38 đọc `droneId` / `droneName` sau khi nhận chuyến. Màn tạo vẫn chọn Operator và hạn. | Xác nhận đổi bước QA thành kiểm tra thiết bị trên W33 sau khi Operator nhận. Nếu PM cần phân thiết bị thì cần quyết định nghiệp vụ và hợp đồng ghi. |
| Danh sách · Lọc AI và mở thẳng chặng thiếu | B có bộ lọc theo AI và hàng ưu tiên theo từng chặng. `GET /api/v1/projects/{projectId}/operations/drone-missions` đang dùng lọc trạng thái giao/nhận và `needsSupplement` ở cấp chuyến. Thiếu trường chặng hành động và bộ lọc AI đã xác nhận cho danh sách phân trang. Phải mở W33 mới biết chặng cụ thể. | Chốt bộ lọc và trường tóm tắt chặng nếu cần đúng thao tác trên danh sách. |
| Danh sách · Phạm vi tất cả | B có nút tạo mở bộ chọn dự án khi đang xem tất cả. FE hiện chọn dự án trên thanh đầu trang trước, phù hợp với danh sách theo `projectId`. | Chốt có cần thêm điểm mở bộ chọn từ nút tạo ở phạm vi tất cả hay không. |
| W33 · Khung mẫu khi xác nhận bề rộng | B đặt ảnh tĩnh từng chặng ngay trên thẻ kiểm. B6.1 cung cấp bản xem nhanh từ `clips[].videoFileId` qua `GET /api/v1/files/{fileId}/preview`. Chưa thấy ảnh tĩnh gắn với phiên bản clip và `reviewId`. PM mở clip hiện hành trước khi xác nhận. | Nếu cần ảnh tĩnh, xác nhận trường khóa nguồn ảnh, phiên bản và quyền đọc. |
| W12 · Nguồn lịch sử và thanh khung hình | PM13 quy định `HISTORICAL` chỉ xem. Hiện hàng chờ hiển thị trạng thái và thông tin dòng lịch sử. Trình xem xác minh file từ clip hiện hành cho `READY`. Chưa có hợp đồng đã xác nhận trong các nguồn trên cho phát clip lịch sử hoặc tải thumbnail xác thực của từng khung để dựng dải ảnh như B. | Chốt phạm vi đọc lịch sử và endpoint/phần quyền nếu cần mở ảnh hoặc video lịch sử. |
| W12 ↔ W13 · Sau khi chọn và quyết định | B tự chọn dòng đầu và tự chuyển tiếp sau quyết định. PM13 yêu cầu không tự mở dòng đầu, khóa theo `canDecide`, `sourceStatus` và phiên bản. Hàng chờ chờ PM chọn, giữ thao tác Trước/Tiếp và tải lại sau ghi. | Chốt có tự chuyển sau W13 hay luôn để PM chọn tiếp. Khi nguồn trả `409 source_not_ready`, bỏ lựa chọn theo PM13. |

Đã kiểm hai lượt trên diff: bố cục và thao tác theo B, sau đó so đường điều hướng và điều kiện ghi với PM13. Typecheck cục bộ đạt. QA trình duyệt, đăng nhập và API thật chưa chạy trong hạng mục này.
