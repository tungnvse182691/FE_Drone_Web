# 01 — Executive Summary (Tóm tắt điều hành)

## Website này làm gì?
**RoadGuard V2** là hệ thống web quản lý bảo hành và sửa chữa hạ tầng đường bộ cho nhà thầu **Hoàng Hải**, kết nối trực tiếp dữ liệu khảo sát bằng Drone/UAV, phản ánh của người dân, kết quả nhận diện khiếm khuyết bằng AI, bản đồ GIS (MapLibre) và nhật ký thi công hiện trường — vận hành theo quy chuẩn **Zero Money** (chỉ quản lý khối lượng & chất lượng kỹ thuật, không tính đơn giá tài chính).

## Các vai trò sử dụng Web
| Vai trò | Phạm vi công việc chính |
|---|---|
| **Chỉ huy trưởng (PM — `PROJECT_MANAGER`)** | Lập kế hoạch & nhiệm vụ bay Drone, thẩm định khiếm khuyết AI/phản ánh người dân, tạo phiếu đo đạc hiện trường, điều phối khẩn cấp (Fast Track), lập & trình duyệt gói sửa chữa, theo dõi tiến độ dự án. |
| **Giám sát (Supervisor — `SUPERVISOR`)** | Thẩm duyệt hồ sơ gói sửa chữa, nghiệm thu hiện trường (so sánh ảnh BEFORE/AFTER & lịch sử bản nộp), quản lý nhân sự & phân quyền, kiểm định nghiên cứu, phân tích rủi ro, quản trị lưu trữ/giữ pháp lý (Legal Hold). |

## Các cải thiện nổi bật trong đợt hoàn thiện RoadGuard V2 Final
1. **Hiệu ứng chuyển giao diện Radial Ripple Theme Reveal:** Chuyển Sáng/Tối lan tỏa dạng gợn sóng tròn mượt mà từ đúng tâm nút bấm (View Transition API + Web Animations API), hỗ trợ `prefers-reduced-motion`, không reload trang, không gọi lại API, không mất dữ liệu form/video/bản đồ.
2. **Làm sạch toàn hệ thống (Information Minimalism & Localization):** Bỏ phụ đề dư thừa dưới tiêu đề trang (`PageHeader`), Việt hóa nhãn còn sót (`Operator`, `Supervisor`), loại bỏ dấu chấm nối chuỗi metadata, bỏ khối *"Đối chiếu bản nộp & hồ sơ nghiệm thu"* thường trực, bỏ *"Tham chiếu ảnh"* (UUID/SHA-256) khỏi UI thường, bỏ dòng thiếu tọa độ quan sát thừa.
3. **Tinh chỉnh các màn hình trọng điểm:**
   - **Dashboard:** Bỏ nút *Xin gia hạn* khỏi widget đồng hồ SLA.
   - **Gói sửa chữa:** Bỏ 2 cột phụ (*Khiếm khuyết*, *Lượt thi công*) khỏi bảng chính, thêm tag ngắn **`Nhanh`** / **`Chậm`**, hết trượt ngang, tên người lập 1 dòng gọn gàng.
   - **Nhân sự & Phân quyền:** Tách thành 7 cột độc lập, cột *Dự án phụ trách* hiển thị gọn 1 dòng + Popover xem toàn bộ danh sách dự án, chiều cao hàng ~64–80px.
   - **Nhật ký hoạt động, Điều phối khẩn cấp, Nghiệm thu, Kiểm định nghiên cứu:** Sửa triệt để lỗi nền trắng / chữ tối trên Obsidian Dark và thay toàn bộ `material-symbols-outlined` sang icon Lucide.
4. **Hiệu năng & An toàn:** Giữ nguyên 100% kiến trúc Cache-First (TanStack Query), WebSession Cookie + CSRF, `authEpoch` isolation, `ETag`/`If-Match`, `Idempotency-Key`, lazy loading, `LAB_CHUNKS=0` trong production build.
