# PM và Giám sát · Đối chiếu HTML với Web thật

Ngày 17/12/2026. Web QA goatH, bản giao diện 8946fb9 và bản sửa popup 01e7856. Dùng gói BE Web PM13 lúc 14:19 và cập nhật phiên lúc 16:05. [Kịch bản](QA-LIVE-PM-SUP.md). Các endpoint ghi theo mã FE bên ngoài gói bổ sung chỉ là hiện trạng cần BE xác nhận.

## Chênh lệch cần quyết định

| Màn và bước | API hoặc trường | Ảnh hưởng và điểm chờ |
|---|---|---|
| PM → Tổng quan → Tất cả dự án | GET /api/v1/projects/operations/summary, có hoặc không có projectIds | Tại thời điểm kiểm, tất cả và 3/6 dự án trả 500. Danh mục thật /projects vẫn trả 200. Web giữ danh sách, hiển thị dấu gạch cho số chưa biết. Cần BE sửa để so sánh đầy đủ bản đồ và tiến độ. |
| PM → Danh sách dự án trong Tổng quan | projects[].mapRoutes, warranties[].scope, warrantyEndDate | HTML có chiều dài tuyến và một hạn chung. Gói tổng hợp chưa xác nhận chiều dài. Web chỉ hiện hạn cấp PROJECT, không suy từ ngày của đoạn. Cần xác nhận nguồn chiều dài và trường hợp nhiều bảo hành. |
| Giám sát → Tổng quan → Chờ duyệt, chờ nghiệm thu | totals.supervisor.pendingApproval, pendingAcceptance | HTML có bốn chỉ số. Web hiện giữ thêm hai số PM13 để truy cập danh sách. Cần chốt vị trí trước khi di chuyển hoặc bỏ hai nút. |
| PM → Chi tiết nhiệm vụ khảo sát | W18 crewId, revisionId | Đã thấy UUID thật ở Đội được giao và Chính sách ghim. Cần xác nhận nguồn tên đội lịch sử và tên phiên bản chính sách. Mã taskCode chỉ đại diện nhiệm vụ. |
| PM → Xác minh → Sẵn sàng | verification-inbox, history, status | Thiếu định nghĩa lọc toàn bộ trang cho tab Sẵn sàng. Không tính tổng từ một trang. |
| PM → Giao việc | W19, W18, W20 | HTML tách tạo nháp và giao. Cần chốt thứ tự và điều kiện chọn nhiều lỗi. |
| PM → Chuyến bay → Bổ sung | W32, W33, legId | Chốt bước chọn thiết bị và khả năng ra lệnh từng chặng ngay từ danh sách. |
| Giám sát → Nghiệm thu → Công bố | W29, W30, W31, GET /cases/{caseId}/reports | Cần xác nhận số vòng, quy tắc hạn và liên kết sau khi công bố. |

## Phiếu theo nhóm màn

- [Điều phối Report và xác minh Case](gap-aae9.md)
- [Giao Crew, chính sách và hậu kiểm](gap-316b.md)
- [Chuyến bay và AI](gap-flight.md)
- [Gói sửa chữa và nghiệm thu](gap-9991.md)
- [Dự án, nhân sự, bản đồ và thiết bị](gap-projects.md)
- [Hồ sơ, thông báo, ngoại tuyến, báo cáo và quản trị](gap-support.md)

Các phiếu là kết quả đọc HTML và mã React. Kiểm tra hiển thị trang không chứng minh các lệnh ghi đã thành công. Chưa có đủ dữ liệu tương đương để so khớp từng ảnh, popup và mọi trạng thái liên vai trò.

## Kiểm trên Vercel bằng phiên thật

PM và Giám sát đều đăng nhập đúng dashboard. Đã tải lại, gọi gia hạn phiên có CSRF và đọc phiên 200, kiểm tra chéo dashboard thấy trang 403, đăng xuất và đọc phiên 401. Trên bản 8946fb9, kiểm tra PM nền tối và SUP nền sáng. Cả bốn chỉ số PM mở đúng danh sách và quay lại đúng dự án. Popup Tạo công việc đóng bằng Escape và trả focus. Mở được chi tiết nhiệm vụ khảo sát và quay lại Tổng quan.

Trên bản 01e7856, đã kiểm lại Chi tiết dự án bằng cả hai tài khoản. Popup mở được, Escape đóng và trả focus về nút ban đầu. Danh mục PM có 6 dự án, Giám sát có 11. Đã đối chiếu dự án trong popup PM với danh mục được cấp quyền. Tổng quan Giám sát trả 200 ở phạm vi toàn bộ và từng dự án trong 11 dự án.

Bảng ghi tiêu đề chính và tràn ngang của toàn trang khi thay đổi viewport. Kiểm tra này không đo tràn bên trong bảng, không xác nhận tất cả thao tác con. Hai dòng Tổng quan PM tương ứng đầu trang và liên kết lịch. Dự án đã chọn có nhiều danh sách trống.

| Vai trò | Đường dẫn | Tiêu đề | Chiều rộng CSS | Tràn ngang tối đa (px) |
|---|---|---|---|---|
| PM | /pm/dashboard | Tổng quan điều hành | 1280/768/390 | 0 |
| PM | /pm/projects | Danh mục dự án | 1280/768/390 | 0 |
| PM | /pm/map | Bản đồ tuyến | 1280/768/390 | 0 |
| PM | /pm/projects/{projectId}/alignment | Tim tuyến & phân đoạn | 1280/768/390 | 0 |
| PM | /pm/personnel | Nhân sự dự án | 1280/768/390 | 0 |
| PM | /pm/field-tasks | Chính sách sửa nhanh | 1280/768/390 | 0 |
| PM | /pm/dashboard | Tổng quan điều hành | 1280/768/390 | 0 |
| PM | /pm/field-tasks | Phân công đội | 1280/768/390 | 0 |
| PM | /pm/surveys | Chuyến bay | 1280/768/390 | 0 |
| PM | /pm/offline | Điều phối ngoại tuyến | 1280/768/390 | 0 |
| PM | /pm/ai-inbox | Xác minh phản ánh | 1280/768/390 | 0 |
| PM | /pm/ai-inbox | Thẩm định AI | 1280/768/390 | 0 |
| PM | /pm/fast-track | Kết quả hiện trường | 1280/768/390 | 0 |
| PM | /pm/defects | Kho lỗi | 1280/768/390 | 0 |
| PM | /pm/proposals | Gói sửa chữa | 1280/768/390 | 0 |
| PM | /pm/acceptance | Nghiệm thu gói sửa chữa | 1280/768/390 | 0 |
| PM | /pm/reports | Báo cáo KPI | 1280/768/390 | 0 |
| PM | /pm/research-validation | Thực nghiệm AI | 1280/768/390 | 0 |
| PM | /pm/audit-trail | Nhật ký hoạt động | 1280/768/390 | 0 |
| PM | /pm/retention | Lưu trữ & Phong tỏa pháp lý | 1280/768/390 | 0 |
| PM | /pm/notifications | Trung tâm thông báo | 1280/768/390 | 0 |
| PM | /pm/profile | Hồ sơ cá nhân & Bảo mật | 1280/768/390 | 0 |
| SUP | /sup/dashboard | Tổng quan giám sát | 1280/768/390 | 0 |
| SUP | /sup/projects | Danh mục dự án | 1280/768/390 | 0 |
| SUP | /sup/map | Bản đồ tuyến | 1280/768/390 | 0 |
| SUP | /sup/projects/{projectId}/alignment | Tim tuyến & phân đoạn | 1280/768/390 | 0 |
| SUP | /sup/cases | Định tuyến phản ánh | 1280/768/390 | 0 |
| SUP | /sup/surveys | Giám sát khảo sát Drone | 1280/768/390 | 0 |
| SUP | /sup/fast-track | Chính sách & Điều phối xử lý nhanh | 1280/768/390 | 0 |
| SUP | /sup/proposals | Danh mục gói đề xuất kỹ thuật | 1280/768/390 | 0 |
| SUP | /sup/acceptance | Bản trình và nghiệm thu | 1280/768/390 | 0 |
| SUP | /sup/field-tasks | Nghiệm thu hiện trường | 1280/768/390 | 0 |
| SUP | /sup/offline | Điều phối ngoại tuyến | 1280/768/390 | 0 |
| SUP | /sup/risk-analytics | Báo cáo KPI & Rủi ro | 1280/768/390 | 0 |
| SUP | /sup/research-validation | Kiểm định mô hình | 1280/768/390 | 0 |
| SUP | /sup/audit-trail | Nhật ký hoạt động | 1280/768/390 | 0 |
| SUP | /sup/personnel | Nhân sự & Phân quyền | 1280/768/390 | 0 |
| SUP | /sup/drones | Quản lý thiết bị Drone | 1280/768/390 | 0 |
| SUP | /sup/system-control | Lưu trữ & Phong tỏa pháp lý | 1280/768/390 | 0 |
| SUP | /sup/notifications | Trung tâm thông báo | 1280/768/390 | 0 |
| SUP | /sup/profile | Hồ sơ cá nhân & Bảo mật | 1280/768/390 | 0 |
