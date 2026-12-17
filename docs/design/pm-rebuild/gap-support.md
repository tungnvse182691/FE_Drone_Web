# F1 và F2 · Giao diện hỗ trợ và báo cáo

Đối chiếu trên `goatH`, từ mốc triển khai `d6d10b16dcfbedf35cf8b3d9fd2dc7f0b9582000` đến HEAD `490e02ed826a88cae0532d7a2b02381598d40db7` cập nhật hướng dẫn QA. Phạm vi là F1/F2 trong [kịch bản QA](QA-LIVE-PM-SUP.md). Repo đã có thay đổi song song ở tài liệu, dự án, thẩm định AI, Fast Track, Crew và gói sửa chữa. Diff của đợt này nằm ở các trang F1/F2 và tài liệu này.

Nguồn nghiệp vụ là `News/news.md`, Web PM13 14:19 `bebb11ce` (MD, README, OpenAPI và luồng trong ZIP), Web QA 16:05 `1da39eb9`. [HTML B](../pm-unslop/office.js), [CSS mẫu B](../pm-task-1/preview.css) và [mẫu Giám sát](sup-control.html) cung cấp bố cục, chữ, màu, thứ tự thao tác và hình thức điều hướng.

## Đối chiếu giao diện

| Màn | Đối chiếu và thay đổi |
| --- | --- |
| F1 · Thông báo | Giữ tiêu đề, hộp thư, STT, dấu chưa đọc, bộ lọc và hành động đầu trang theo khả năng hiện có. Khi mở chi tiết, dùng tiêu đề của màn con. Quay lại hủy truy vấn nguồn đang chạy. Đổi dự án bỏ chi tiết và bộ lọc của phạm vi trước. Lỗi đánh dấu đọc hiện tại màn thao tác và nút chỉ báo thành công khi thao tác trả về thành công. |
| F1 · Hồ sơ cá nhân | Bố cục hai cột gồm thẻ danh tính và danh sách dự án, xếp một cột khi hẹp. Giữ khối chỉnh hồ sơ và bảo mật. Hai tab có liên kết với vùng nội dung tương ứng khi điều khiển bằng bàn phím. |
| F1 · Điều phối ngoại tuyến | Giữ tab theo loại tài nguyên, trạng thái có chữ và các biểu mẫu đã nối API. Chi tiết có tiêu đề riêng và nút quay lại. Quay lại hủy đọc chi tiết và phản hồi muộn của thao tác thu hồi không mở lại màn con. Biểu mẫu của Giám sát được ẩn khi xem chi tiết và giữ bản nhập khi quay lại cùng phạm vi. Browser Back đi qua lịch sử đổi tab. |
| F1 · Kiểm soát và lưu trữ | Mẫu SUP cho thứ tự tab, cột trạng thái và thao tác Xem hồ sơ trước thao tác phong tỏa. React giữ các luồng xem căn cứ và xác nhận hiện có. Browser Back đổi tab, thay đổi phạm vi đóng màn con, và lựa chọn dự án ngoài phạm vi được ghi rõ trên bộ chọn. |
| F2 · Báo cáo và nhật ký | Tiêu đề trang chi tiết báo cáo dùng kiểu chữ, nhịp và bố cục co dòng của nhóm báo cáo theo B. Các phần thống kê, nguồn, xuất và xem chi tiết dùng dữ liệu hiện có. Bộ lọc loại sự kiện giữ nguyên các trang nhật ký đã tải và có nhãn phạm vi cạnh bộ lọc. |
| F2 · Nghiên cứu và RPT-09 | Giữ phần kiểm định có đơn vị và hai bảng STT. Hai nhóm có Trang trước/Trang sau độc lập. Đổi trang xóa lựa chọn của bảng đó. Khi đơn vị chi tiết khác đơn vị đợt đã chọn, hiện lỗi và cho đọc lại. |

## Điểm cần xác nhận

Các endpoint hiện trạng dưới đây lấy từ mã frontend khi bàn giao Web chưa xác nhận hành vi. Các cột tác động ghi rõ quyết định cần có trước khi đổi thiết kế.

| Màn | Bước | Endpoint hoặc trường | Tác động |
| --- | --- | --- | --- |
| F1 · Thông báo | Đếm việc cần xử lý và đánh dấu cả dự án | FE gọi `GET /api/v1/notifications/operations` có `projectId`, `read`, `search`, `from`, `to`, `cursor` và dữ liệu từng dòng. Thiếu tổng số việc còn mở và định nghĩa “cần xử lý”. FE gọi `POST /api/v1/notifications/read-batch` cho hộp thư với mốc `asOf`. | Chốt định nghĩa và nguồn bộ đếm, giới hạn của lệnh đánh dấu theo dự án và nhãn đi kèm. Hiện số đang hiển thị mô tả các dòng đã tải, và thao tác toàn hộp thư có nhãn theo phạm vi tác dụng. |
| F1 · Thông báo | Mở nguồn cũ và Browser Back từ nguồn | FE đọc `GET /api/v1/notifications/{id}` và `/scope`, dùng `sourceKind`, `sourceId`, `projectId` và tham chiếu theo loại nguồn. Bàn giao chỉ mô tả rõ danh sách S09. | Xác nhận tập loại nguồn và ID đích hiện hành, nhất là hạng mục sửa chữa và biện pháp an toàn. Nút quay lại tại màn con giữ danh sách trong cùng lượt mở. Browser Back từ hồ sơ nguồn cần QA riêng về khôi phục lọc, trang và lựa chọn sau khi route hộp thư được mở lại. |
| F1 · Hồ sơ | Xem bảo hành hoặc cập nhật hồ sơ | FE dùng `GET/PUT /api/v1/profile` và `/api/v1/me/phone-number`. `assignedProjects[]` của FE có `id`, `name`, `code`. PM13 mô tả `warranties[]` trong tổng quan dự án theo phạm vi và đoạn. | Chốt bảo hành có cần hiện ở hồ sơ hay không, và nghĩa của từng dòng khi một dự án có nhiều nghĩa vụ. Xác nhận quyền của luồng hồ sơ, điện thoại và đổi mật khẩu trong bản QA hiện tại. |
| F1 · Ngoại tuyến | Hiển thị nhiệm vụ chờ nhận/đã đồng bộ và mở kết quả | FE đang dùng `GET /api/v1/projects/{projectId}/offline/packages` phân trang. Gói, thiết bị và cấp quyền khác đối tượng nhiệm vụ minh họa trong B. Cần nguồn liên kết nhiệm vụ, trạng thái tổng hợp và phạm vi đọc batch/origin qua Web. | Chốt nghiệp vụ cho thẻ nhiệm vụ và liên kết chi tiết. Ca QA cần kiểm lại quyền đọc, thu hồi và kết quả đồng bộ bằng hồ sơ đúng dự án. |
| F1 · Danh mục hệ thống | SOP thêm hoặc sửa loại khiếm khuyết | FE PM đọc `GET /api/v1/catalog/defect-types` còn tab SUP dùng `/api/v1/catalog/defect-types/admin` và có thao tác ghi như mẫu SUP. | Chủ sản phẩm xác nhận quy chế và hợp đồng tab SUP trước khi đổi nguồn đọc, quyền hoặc thao tác tạo/sửa. Chưa có căn cứ từ bàn giao để coi thao tác trong HTML là nghiệp vụ đã duyệt. |
| F1 · Lưu trữ và phong tỏa | Mở hồ sơ, xác nhận hoặc giải tỏa | FE đang đọc danh sách `GET /api/v1/projects/{projectId}/retention/evaluations` qua Web. FE còn dùng `GET /api/v1/retention/holds/{id}`, `POST /api/v1/retention/holds` và `POST /api/v1/retention/holds/{id}/release`. Ngày bảo hành trên hàng lưu trữ hiện đến từ `work-package`, trong khi PM13 dùng `warranties[]` theo phạm vi/đoạn. | Xác nhận nguồn đầy đủ lệnh, quyền ghi, phạm vi một lệnh và cách tóm tắt bảo hành. Mẫu SUP dùng popup. React dùng trang con cho nội dung căn cứ, tệp và xác nhận. Cần duyệt phương án trình bày khi nội dung thật dài hoặc có nhiều lệnh. |
| F2 · Báo cáo | Đọc tiến độ như B, mở phần việc còn lại và xuất hồ sơ | PM13 `GET /api/v1/projects/operations/summary` có `pm.submittedCrews`, `pm.acceptedCrews`, `pm.completeMissions`, `pm.missions`. Mẫu B trình bày tỷ lệ tổng hợp và danh sách việc, còn màn báo cáo đọc nguồn báo cáo theo dự án. | Chốt phạm vi KPI tổng, mẫu số và nguồn khi mở từng dòng trước khi đổi báo cáo sang mô hình của B. Cần QA phạm vi như bộ lọc khi mở nguồn hoặc tải hồ sơ xuất. |
| F2 · Nhật ký | Lọc theo loại sự kiện toàn bộ lịch sử | FE gọi `GET /api/v1/projects/{projectId}/reports/timeline` có `aggregateType`, `aggregateId`, `from`, `to`, `search`, `sourceType`, `sort`, `cursor`, `pageSize`. Chưa thấy tham số lọc chính xác `action`. | Bộ lọc loại sự kiện chỉ áp dụng cho các dòng đã tải. Cần tham số API hoặc quyết định giữ hành vi hiện tại khi tìm cả lịch sử. |
| F2 · Nghiên cứu và RPT-09 | Xem phân tích đúng/sai/bỏ sót của B và duyệt cặp mẫu | PM13 xác nhận `GET /api/v1/projects/{projectId}/validation-runs`, `GET /api/v1/validation-runs/{runId}` và định danh cặp `groundTruthId`, `derivedMeasurementId`, `sampleId`, `roadSectionVersionId`, `measurementType`, `unit`, `derivedUnit`. Thiếu nguồn số khung và bộ đếm đúng/sai/bỏ sót của biểu đồ B. | Giữ đơn vị từng nguồn và số liệu kiểm định hiện hành. Cần quyết định về nguồn cho biểu đồ B và hợp đồng các thao tác huấn luyện ngoài RPT-09. QA cần hai trang cho mỗi bảng và dữ liệu có nhiều đơn vị. |

## Kiểm tra

- Rà lần một các nguồn PM13 và cập nhật phiên 16:05, luồng PM/SUP và các bước đổi phạm vi/chọn dòng.
- Rà lần hai diff F1/F2, đường quay lại, hành vi lỗi và trạng thái yêu cầu đang chờ.
- `node ./node_modules/typescript/bin/tsc --noEmit` đạt. QA trực quan 390/1280 px, sáng/tối, popup, bàn phím, lịch sử trình duyệt và HTTP với tài khoản thật do đầu mối chạy QA. Chưa có kết quả kiểm trực quan, kiểm API thật hoặc duyệt ngoài trong lượt này.
