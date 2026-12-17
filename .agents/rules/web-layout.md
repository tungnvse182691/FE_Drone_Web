# Quy tắc layout RoadGuard Web

Áp dụng khi thiết kế, sửa, review hoặc nối dữ liệu vào UI Web. Đọc [skill](../../skills/roadguard-web/SKILL.md), [DESIGN.md](../../skills/roadguard-web/DESIGN.md) và [hướng dẫn dựng màn](../../docs/ai-handover/WEB-MOBILE-LAYOUT-GUIDE.md).

## Bố cục và thao tác

- Tái sử dụng khung văn phòng, component, điều hướng và quyền hiện có. Header cho biết tên màn và đối tượng. Đặt hành động chính tại vùng ra quyết định. Hiển thị mã ổn định bằng mono. Ghi rõ mốc giao, hạn và lần cập nhật khi có dữ liệu. Trạng thái có chữ và thể hiện được qua công nghệ hỗ trợ, dùng icon khi cần.
- Giữ bảng và công cụ so sánh khi tác vụ cần mật độ thông tin. Ở cửa sổ hẹp, đưa thông tin quan trọng lên trước và xếp lại theo thứ tự đọc. Vùng cuộn ngang chỉ được khoanh trong bảng cần đối chiếu cột. Xem được đầy đủ mã, trạng thái, lý do khóa và cảnh báo. Rút gọn câu diễn giải trùng lặp trước. Với mô tả dài, dùng bản tóm tắt và nút xem đầy đủ bằng bàn phím khi phù hợp. Nhãn hành động có thể xuống dòng nếu rút gọn làm sai nghĩa.
- Chọn một vùng cuộn trang chính. Bản đồ, bảng kỹ thuật và thư viện ảnh được có vùng cuộn riêng khi thao tác đòi hỏi. Khung cuộn có kích thước hữu hạn, điều khiển dùng được bằng bàn phím và footer không che nội dung. Panel hẹp và hộp thoại dùng cơ chế focus hiện có, Escape đóng lớp trên, focus quay về nút mở.
- Tái sử dụng MapLibre, bộ điều khiển và kiểu bản đồ sẵn có. Đồng bộ lựa chọn bằng ID giữa bản đồ, danh sách và panel. Giữ nguồn ảnh, vị trí và mức cảnh báo tách biệt. Khi thiếu GPS, bản đồ hay quyền truy cập, giữ đường đọc chi tiết bằng văn bản. Hiển thị chú giải cho dữ liệu bản đồ, giữ attribution và dùng màu paint phù hợp với cả hai nền/theme.
- Back và tải lại có hành vi rõ ràng. Lưu bộ lọc và ID lựa chọn vào URL nếu route có quy ước tương ứng. Khi đổi dự án hoặc phiên đăng nhập, bỏ lựa chọn không còn hợp lệ. Khôi phục cuộn khi trở lại danh sách nếu còn đúng ngữ cảnh. Bảo vệ bản nháp theo pattern đang dùng.

## Dữ liệu và trạng thái

- Mỗi trường, nút và quyền trỏ đến contract hoặc code đang áp dụng. Mẫu Stitch và Mobile cung cấp hình thức. Khi Web đã tích hợp, dùng kết quả thật và thể hiện riêng đang tải, trống, 403, lỗi mạng, lỗi dữ liệu và trường chưa có. Dùng fixture có nhãn trong preview/test tách biệt. Ghi thiếu API theo mẫu hướng dẫn.
- Giữ nội dung đang xem khi refresh nền nếu đúng đối tượng và quyền. Khi gửi mutation, dùng lifecycle hiện có để khóa lần gửi lặp, hiển thị đang gửi và chỉ xác nhận ở mức BE đã trả về. Dùng lỗi tại vùng thao tác chịu trách nhiệm, có đường thử lại hoặc tải lại khi phù hợp. Chờ đồng bộ và đã duyệt là hai trạng thái riêng nếu API có cung cấp.
- Trước mỗi đợt thiết kế, soát ảnh mẫu, component tái sử dụng, role, trạng thái và breakpoint. Tách preview để duyệt trước khi nối API cho màn mới hoặc đổi luồng. Dùng màu từ token ngữ nghĩa. Cập nhật tài liệu cùng thay đổi khi sửa shell, component dùng chung hoặc quy ước token.

## Điều kiện kiểm

- [ ] Kiểm desktop 1440 × 900, cửa sổ 1024 × 768 và Web hẹp 390 × 844, sáng/tối. Với thay đổi sidebar, thử sát 768 px. Thử chữ dài và zoom.
- [ ] Tab qua điều hướng, bộ lọc, hàng, bản đồ hoặc phương án thay thế, viewer và nút chính. Kiểm Back, Escape, focus, tên truy cập và dấu hiệu ngoài màu.
- [ ] Thử dữ liệu có/không, ảnh lỗi tải, thiếu GPS, quyền, mất mạng và lỗi gửi nếu có liên quan. Kiểm ID lựa chọn trên hai dòng trùng tên, không hiện trạng thái thành công sớm.
- [ ] Ghi ảnh hoặc log kiểm nhận diện và tương tác ở lượt một, hợp đồng và quyền ở lượt hai. Phân biệt preview, trình duyệt tích hợp và BE thật.

**PM và Giám sát · ưu tiên giao diện** — [HTML B đã duyệt và quy trình đối chiếu](../../docs/design/pm-rebuild/README.md) quyết định bố cục, màu, chữ, khoảng cách và tương tác khi có khác biệt với V2, Stitch hoặc Mobile. Với màn riêng của Giám sát, dựng HTML cùng khung B và đúng quyền trước. Chỉ chuyển từng màn sang React sau khi kiểm ảnh sáng/tối, phạm vi dự án và responsive. Dữ liệu mẫu chỉ dùng trong HTML và kiểm thử.
