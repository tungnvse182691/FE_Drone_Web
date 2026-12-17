# FE02 · Biên bản duyệt giao diện 18/12/2026

Nhánh feat/ui-v2-redesign từ goatH 0e79233. S1 chỉ thay điều phối SUP. Màn cũ giữ nguyên ngoài phạm vi này. Bộ ảnh lưu trên máy tại D:/Project FE/FE02-S1-Dashboard-Review. Dữ liệu mô phỏng, ảnh mẫu Đường số 2 chỉ để kiểm bố cục, không thể hiện vị trí thật. Bản đồ nền tải qua MapLibre. CompanyMap cho tim tuyến. Geo mô phỏng trả bề rộng 3 m rồi 4 m tại offset 110 m. Ảnh phóng gần dùng tuyến đầu đã chọn.

## Chạy lại

Chạy npm ci và npm run dev -- --host 127.0.0.1 --port 5186 --strictPort. Mở trang riêng của Playwright MCP. Đọc từng tệp JS dưới đây và truyền nguyên hàm vào browser_run_code_unsafe. Các tệp chỉ dành cho môi trường kiểm thử. Cập nhật photoRoot nếu bộ 3 ảnh mẫu nằm ở đường dẫn khác. Dùng cùng page, fixture chặn các lệnh /api/v1 ở lớp mạng, trả 501 nếu không khớp. Không dùng với tài khoản thật.

1. dispatch.playwright.js rồi smoke.playwright.js. Mong đợi ok và mỗi loại lệnh chỉ một lần.
2. Nạp lại dispatch.playwright.js rồi neg, photo, access theo thứ tự, cùng đuôi .playwright.js. Mong đợi [409,412,428], 0 ảnh sau khi mất quyền và ba thông báo khác nhau. PM nhận màn 403, không gọi hàng chờ.
3. Nạp lại fixture và chạy dashboard.playwright.js. Chỉ chụp 1280×720, Light-only. Đóng trang riêng sau test.

Các biên bản dưới đây là lịch sử trước khi đổi phạm vi.

## Kiểm tra Dashboard S1 trên nền d72eaa1

Chạy lại dispatch.playwright.js rồi dashboard.playwright.js trong Playwright MCP. Luồng thành công có 0 lỗi HTTP, 0 request thất bại, 0 lỗi console. Các ca 403, 409, 412, 428, 503 chạy riêng bằng fixture. Không nghiệm thu API live.

- Wheel 16 → 19.002, scrollY giữ 0. Khi thu sidebar, khung rộng từ 766 lên 942 px và chỉ còn hai request. Thu thêm hàng chờ đạt 1326 px. Overlay 1414×874. Esc trả đúng khung và zoom. Lightbox mở được ảnh và giữ lựa chọn.
- Năm ảnh S1-*.png cùng A7K29, tuyến đầu. Không tràn ngang. Dữ liệu hình học giả lập để kiểm tỷ lệ, không dùng đối chiếu tên phố hoặc vị trí thật.
- check-s1 đạt, npm run build đạt, 61 kiểm thử trọng tâm đạt. Chạy thêm manualQaG06, officeReferenceShell, uxPatchPack được 68/69. AlignmentHeader trên nền d72eaa1 đã không chứa chuỗi <RgSelect mà uxPatchPack yêu cầu. Không đổi màn PM hoặc nới assertion. Bốn kỳ vọng navigationShell cũ vẫn lệch.
- Dừng ở S1. Chưa push, deploy hay sửa BE.

## Kết quả local đợt đầu trước khi chỉnh Dashboard

|Ca|Ghi nhận|
|---|---|
|S01–02|Hàng chờ không tải trước chi tiết. Tìm thấy X2C97 ngoài trang đầu, đổi sort, tìm rỗng, xóa tìm và tải thêm.|
|S03–05|A về chậm sau B cùng Case, vẫn mở B. Chuyển Report xóa lựa chọn. Không GPS hoặc chưa chọn tuyến thì khóa chuyển.|
|S06|503 thumbnail cho mở bản gốc, 403 gỡ ảnh. Chưa đợi proof hết hạn theo thời gian.|
|S07–08|Bấm đúp xác nhận chuyển chỉ gửi một W08. W09 đúng Report. Fixture kiểm If-Match và Idempotency-Key. Đọc lại danh sách sau thành công.|
|S09|409, 412, 428 đọc lại W07, giữ lời nhắn, không tự gửi. Chọn Ở lại khi đổi Report giữ nháp.|
|S10–11|Hàng chờ trống, tìm không thấy, 403, 503 có thông báo riêng. PM mở URL SUP bị chặn. Chưa thử mất mạng vật lý hay đổi phiên live.|
|S12|Esc trả focus, Back giữ vị trí sau tải thêm. Ba cỡ không tràn trang. Chưa kiểm zoom trình duyệt 200%.|

Build thành công, Vite cảnh báo kích thước chunk MapLibre. 53 kiểm thử trực tiếp qua Node đạt, gồm 6 test mới. check-s1 và check-source-reference đạt. Console luồng thành công không có lỗi hoặc cảnh báo. Các ca lỗi cố ý chạy riêng.

Hồi quy bổ sung ở navigationShell.test.mjs và pm13CaseReportProgress.test.mjs có 7 đạt và 5 lỗi, tái hiện cả trên goatH 0e79233. Bốn ca về số nhóm, quyền menu/lệnh và tên báo cáo, một ca so khớp object có thêm sort undefined. Chưa kết luận quyền thật từ kiểm thử này. Không sửa kỳ vọng cũ để lấy kết quả xanh. Chưa kiểm API máy chủ, chưa deploy. Dừng duyệt ảnh FE02.
