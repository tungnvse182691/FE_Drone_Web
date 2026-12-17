# Giám sát Web · Đề xuất dữ liệu cho ảnh, nhật ký và bản đồ

**PROPOSED · 17/12/2026** — Đối chiếu bàn giao Supervisor API Screenflow 1da39eb9 và kiểu dữ liệu FE trong src/api/pm12/dto.ts. Chưa kiểm tra response trên server. Nhờ BE xác nhận trường tương đương nếu đã có và gửi ví dụ JSON đã ẩn dữ liệu cá nhân. Các tên trường dưới đây là đề xuất.

A = /api/v1, P = A/projects/{projectId}, C = A/cases/{caseId}.

## 1. Ưu tiên cao · Ảnh ngay trên thẻ công việc

Khi SUP mở danh sách, Web cần nhận biết dòng nào có ảnh được phép xem trước khi tải ảnh. Hiện chưa thấy cặp fileId và sourceId đại diện trong các dòng sau.

- GET P/operations/tasks và GET P/operations/packages. Ưu tiên hai danh sách này. Với nhiệm vụ, xin xác nhận thêm trường tiêu đề ngắn nếu có để hiển thị cạnh taskCode.
- GET P/operations/priorities và GET P/operations/schedule cùng hai bản toàn dự án GET A/projects/operations/priorities và GET A/projects/operations/schedule. Chỉ áp dụng cho nguồn có ảnh hiện trường mà SUP được xem.

Đề nghị trả previewEvidence dạng { "fileId": "<UUID>", "sourceId": "<UUID>" } hoặc null khi chưa có ảnh hay thiếu quyền. BE chọn ảnh đúng nguồn và đúng dự án của dòng. Không trả URL gốc. Web chỉ xin quyền W35 cho thẻ đang hiển thị, giữ proof trên contentUrl khi thêm thumbnail=true và cho thử lại khi gặp 503 thumbnail_unavailable. Cách này tránh gọi thêm chi tiết từng dòng để tìm ID. Kết quả đã có before[] và after[] dùng lại cặp ID hiện hữu.

**Riêng hàng chờ phản ánh** GET A/operations/routing-inbox chưa nêu ID ảnh. Nếu cần ảnh ngay trên hàng chờ, xin thêm photoFileId tùy chọn theo từng reportId. Chi tiết đã có W07 photoFileIds. Web dùng W41 GET C/reports/{reportId}/files/{fileId} cho ảnh Reporter. Xin xác nhận W41 hỗ trợ ảnh thu nhỏ thế nào.

## 2. Nhật ký · Chỉ mở rộng nếu cần xem xuyên suốt nghiệp vụ

GET P/reports/timeline đã đủ dựng trục thời gian cho các nguồn được nêu gồm Project, SurveyRequest, SurveyDataVersion, DatasetAssessment và BaselineSelection. Xin xác nhận các sự kiện nào đã nằm trong Project khi lọc theo sourceType.

Nếu thiếu, đề nghị bổ sung sự kiện điều phối phản ánh, giao Crew, nộp kết quả, duyệt hoặc trả gói, làm lại, nghiệm thu và công bố từng Report. Cần định danh sự kiện ổn định, thời điểm, vai trò hoặc tên người thao tác theo quyền, hành động, loại nguồn, UUID, mã hiển thị, dự án và trạng thái trước/sau nếu có. Giữ phân trang cursor ổn định khi trùng giờ và cảnh báo PARTIAL. Nếu thiếu nguồn, Web chỉ hiện lịch sử có dữ liệu.

## 3. Điều phối · Xác nhận cách tô sáng đúng đoạn đường

W07 GET C/routing?reportId=… trả candidates[].routeId là UUID phiên bản đoạn công bố. W39 GET P/routes/{routeId} nhận UUID tuyến Crew R4. Web không dùng lẫn hai ID.

Xin BE chỉ rõ trường đối chiếu từ ứng viên W07 sang hình học GET A/company/road-map đúng phiên bản tại evaluationVersion. Nếu chưa có, đề nghị cung cấp tham chiếu phiên bản tương ứng hoặc hình học đoạn được đánh giá. Khi chưa đối chiếu được, Web chỉ ghim điểm Report và hiển thị kết quả BE, không tự suy ra tuyến hay tính lại eligible.

## Kiểm tra khi bàn giao

- Cùng Case có hai Report khác ảnh. Đổi Report không giữ ảnh hay tuyến cũ.
- Chuyển dự án, mất quyền, dòng không ảnh và lỗi tạo thumbnail đều không làm lộ ảnh hoặc chặn mở chi tiết.
- Nhật ký phân trang không trùng hoặc mất sự kiện cùng thời điểm. Khi tuyến thay phiên bản, đoạn tô sáng phải khớp lần đánh giá.

Popup lọc, bố cục timeline và MapLibre không cần endpoint mới. Ghim tổng quan dùng mapRoutes[].start, kho lỗi dùng coordinates, tuyến R4 dùng centerline và sections[] từ W39.