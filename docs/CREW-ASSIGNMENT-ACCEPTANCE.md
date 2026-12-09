# Crew Assignment — nghiệm thu PM và Supervisor

## Git

Worktree integration trên nhánh integration/hoang-khoa-release, baseline bd792516. Đã kiểm tra fork Khoa trực tiếp bằng git ls-remote. Nhánh remote là dc4a2335f2a41312befc46b16eb483f9512b377f.

| Checkpoint | Ahead | Behind |
| --- | ---: | ---: |
| a3d02d61 | 25 | 0 |
| 55ce7e15 | 26 | 0 |
| bd792516 | 27 | 0 |

Parent của 55ce7e15 là a3d02d61. Parent của bd792516 là 55ce7e15. Số 38 tái hiện được khi so 55ce7e15 với ref local cũ khoa/integration/hoang-khoa-release tại 2072b9a3. Lịch sử ba checkpoint nối tiếp trực tiếp.

## Function Inventory và quyền

| Chức năng | PM | Supervisor | Căn cứ |
| --- | --- | --- | --- |
| Gói và hạng mục | Đọc trong dự án được phân công | Đọc và phê duyệt theo quyền dự án | /pm/proposals, /sup/proposals, /sup/proposals/:id |
| Danh sách giao đội | Xem hạng mục ReadyToAssign theo dự án và mở bằng liên kết projectId/packageId/itemId từ gói | NOT_APPLICABLE cho lệnh giao. Route PM bị chặn | /pm/repair-batches/assign, AssignCrew, ProtectedRoute |
| Bộ lọc và tìm kiếm | Chọn từ danh sách dự án/mã hạng mục hoặc mở từ gói | Dùng danh sách gói | AssignCrew hiện dùng select và deep link |
| Giao Normal | Chọn nguồn, đội còn hiệu lực, hạn, chỉ dẫn. Chỉ giao Normal đã duyệt và còn chờ giao | NOT_APPLICABLE | SWG-151 |
| Giao Fast Track | Điều phối nhanh, policy/checklist từ nguồn công bố | Đọc phạm vi được cấp | Kế thừa FAST-TRACK-ACCEPTANCE.md |
| Phạm vi, phương án, checklist | Phạm vi từ nghĩa vụ và nguồn khiếm khuyết. Phương án và checklist thuộc hạng mục đã duyệt | Xem từ gói/chi tiết được cấp quyền | AssignCrew đối chiếu nguồn. Không có trường sửa phương án tại bước giao |
| Đổi đội, hủy | Qua hồ sơ nhiệm vụ nếu điều kiện trạng thái, quyền và version cho phép | Chỉ đọc theo scope | fieldTaskActions và màn Đo đạc hiện trường, kế thừa FIELD-MEASUREMENTS-ACCEPTANCE.md |
| Sau giao việc | Xem nhiệm vụ theo projectId và taskId đã xác minh | Đọc hồ sơ liên kết theo quyền, bàn giao sang Nghiệm thu | /pm/field-tasks, /sup/field-tasks, /pm/acceptance, /sup/acceptance |

## API và validation

| Dữ liệu | Kiểm tra |
| --- | --- |
| Dự án, gói, hạng mục | GET /projects, /projects/{projectId}/repair-packages và GET items dưới gói. GET item trước lệnh kiểm ID, dự án, Normal, ReadyToAssign, defect, obligation và ETag tương ứng version. |
| Crew | GET /projects/{projectId}/members lấy thành viên CREW đang ACTIVE và còn hiệu lực. Form buộc chọn từ kết quả dự án; tên trùng gắn mã ngắn theo ID và payload giữ ID đầy đủ. Server vẫn quyết định assignee_not_authorized. |
| Nguồn và GIS | GET Defect, item source-defect, road-coverage, geometry và segment-sets. Frame hash của pin phải khớp locationVersion. Với AI, đối chiếu candidate, decision và dataset trước khi dùng surveyId. Fast Track giữ resolver riêng. |
| Hạn | Bắt buộc, phải ở tương lai và hiển thị theo giờ Việt Nam. Form ngày dùng cuối ngày UTC+07:00. Lỗi máy chủ due_at_must_be_future gắn vào ô hạn. |
| Chỉ dẫn | Trim ở biên gửi, giữ nguyên bản nhập khi lỗi. Nội dung sau trim phải có giá trị. |
| Payload Normal | POST /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/assign, RepairItemAssignInput với task và reason. Giữ defectVersion, sourceKind, surveyId khi SURVEY, routeVersionId, pin nguồn, POST_REPAIR, assignee và dueAt; giữ bộ trường đo đạc hiện có. |
| Ghi và đọc lại | SWG-151 yêu cầu Idempotency-Key, If-Match mạnh và WebSession/CSRF. Receipt có item, nghĩa vụ, assignment và task. GET item và GET /projects/{projectId}/field-inspection-tasks/{taskId} kiểm ràng buộc và đúng người được giao. |

## Workflow, recovery và session

Normal đi từ gói được duyệt tới ReadyToAssign rồi giao đội. Kết quả thành công hiện liên kết nhiệm vụ chỉ sau khi xác minh cả item lẫn task. Đối soát khi còn biên nhận chỉ đọc GET. Ca mất phản hồi POST giữ journal theo tài khoản và replay đúng key/body/If-Match qua thao tác explicit. Ca từ chối dứt khoát do version conflict giải phóng journal. Hành động đổi đội/hủy thuộc hồ sơ nhiệm vụ, gồm trạng thái nhận việc, START, bằng chứng, bản nộp và lý do tùy điều kiện hiện hành.

Đọc đội dùng AbortSignal theo dự án và authEpoch. Kết quả nguồn cũ bị bỏ khi chuyển hạng mục hoặc phiên. Service kiểm tài khoản/vai trò/epoch trong chuẩn bị, lúc serialize sau CSRF và sau response. Kiểm thử hiện có xác minh tài khoản khác không xem hoặc replay journal. Bộ ca browser chuyển tài khoản đúng từng ranh giới GET/CSRF/POST và ca tranh chấp phiên phía Supervisor còn mở.

## UI/UX Information Simplification & Data Quality

Phân biệt đội cùng tên bằng ID, trạng thái tải đội và lỗi đọc thành viên. Lỗi thiếu đội, hạn, nguồn và chỉ dẫn hiển thị tại trường và focus vào trường bị lỗi khi gửi. Hiển thị chữ Việt cho chế độ sửa chữa và bỏ lời cam kết chuyển GPS tức thời cùng hướng dẫn 150 m không có nguồn xác minh cho form này. Giữ nút Đối chiếu lại và sao chép ID đầy đủ ở journal. Sau thành công có Xem nhiệm vụ và Về gói sửa chữa.

Dùng Card, Button, InputField, CopyButton, Lucide và semantic tokens của RoadGuard. Tham chiếu AGENTS.md, skills/roadguard-web, AI Handover và Design System Solar Orange/Obsidian. Màn giao không hiển thị Km. Kiểm thử Km, ảnh ngang/dọc, zoom/retry tại panel hồ sơ nguồn thuộc gói sửa chữa được kế thừa theo báo cáo trước. Chưa có ca riêng cho chuyển ảnh nhanh hoặc tile live ở lượt này.

## Browser và Network

- FIXTURE_VERIFIED. Chrome mở trực tiếp deep link ReadyToAssign. Chọn được đúng một trong hai đội trùng tên, loại đội hết hạn, focus lỗi thiếu dữ liệu, giữ 0 POST khi form sai, trim chỉ dẫn. Double-click phát một POST với strong If-Match chuyển từ weak ETag khớp version, CSRF và idempotency. Sau GET 503, F5 vẫn thấy Đối chiếu lại. Recovery chỉ GET và mở đúng link task. Supervisor dùng context riêng và bị chặn trên route PM.
- FIXTURE_VERIFIED. Khi mất phản hồi POST trước receipt, F5 và Đối chiếu lại gửi lại đúng body, Idempotency-Key, If-Match mạnh và CSRF. GET xác minh trả đúng nhiệm vụ. Với HTTP 409 concurrency_conflict, form giữ nội dung nhập, journal được xóa và F5 không gửi lại POST.
- FIXTURE_VERIFIED. BEFORE tại bd792516 và AFTER của bản vá có 12 ảnh PM mỗi bộ, cả Light/Dark tại 1920×1080, 1440×900, 1366×768, 1280×720, 768×1024 và 390×844. Kiểm rectangle CTA sau cuộn và không tràn ngang trong fixture.
- LIVE_READ_VERIFIED. Localhost:5175, CSRF 200 cho hai vai trò. PM tải được danh sách chờ giao. Supervisor bị chặn trên route PM và đọc bảng gói với 10 dòng. Mỗi vai trò có 12 ảnh, không tràn ngang. Lượt live chưa có bằng chứng hồ sơ Normal sẵn sàng giao hoặc readback sau giao. Quyền source-defect của Supervisor kế thừa live item-scoped đã ghi nhận trong REPAIR-PACKAGES-ACCEPTANCE.md.
- BLOCKED_UAT. Mutation business chỉ chạy với fixture. Còn mở ca live Normal có nguồn sẵn sàng và quyền đọc nhiệm vụ Supervisor sau khi giao. Các ca browser đổi phiên tại từng điểm, GIS tile, ảnh chuyển nhanh và thông báo lỗi theo từng mã Backend chưa được nghiệm thu trọn bộ.

Ảnh và log nằm ngoài source trong thư mục visualizations của chat. Bộ crew-normal-before và crew-normal-after dùng cùng fixture. Bộ crew-live-after là đọc live.

## Regression

Typecheck và production build đạt. Vite cảnh báo kích thước chunk MapLibre. Regression toàn repo 465/465. Inbox 25/25 và Drone/Survey/AI 127/127 khớp đúng tên ca theo cohort. Focused Crew Assignment 17/17, Fast Track 7/7 và Repair Packages 2/2.

## Backend gaps và handoff Nghiệm thu

Giữ 12 mục của ROADGUARD-BE-VALIDATION-GAPS.md. Phạm vi Late Claims của Supervisor tiếp tục là CONTRACT_UNVERIFIED. FASTTRACK-CONTRACT-001 tiếp tục theo dõi quyền nguồn và bộ trường tuyến/phân đoạn. Không suy luận khả năng đọc dựa trên test fixture.

Ba nguồn BE sau trả HTTP 200 tại đúng SHA. Đây là bằng chứng tài liệu contract được công bố. Runtime ở localhost:5175 và khả năng nối của FE vẫn cần kiểm trong task Nghiệm thu. Tìm theo discriminator tại baseline trước không thấy tích hợp FE.

- [NORMAL_OFFLINE_EVIDENCE_V1](https://github.com/HoangAnhVu2207/RoadGuardSystem/blob/1591721595c13988aa1960ad16176ece20aa70eb/deploy/fe-handoff/NORMAL-OFFLINE-EVIDENCE-ACCEPTANCE.md) qua luồng PM review, giữ effective submission và item version.
- [FT_SIGNED_EVIDENCE_REVIEW_V1](https://github.com/HoangAnhVu2207/RoadGuardSystem/blob/1591721595c13988aa1960ad16176ece20aa70eb/deploy/fe-handoff/TUNG-FULL-SIGNED-FASTTRACK.md) qua readback item và PM ACCEPT Full Signed.
- [FT_RECONCILED_EVIDENCE_REVIEW_V2](https://github.com/HoangAnhVu2207/RoadGuardSystem/blob/1591721595c13988aa1960ad16176ece20aa70eb/deploy/fe-handoff/FAST-TRACK-TIME-RECONCILIATION.md) qua provenance, đối soát thời gian và FINISH sync muộn.

Figure 16 cần UI-13 PM thẩm định hồ sơ sửa chữa qua EvidenceCloseoutDetail từ Nghiệm thu PM và UI-05 Supervisor xác nhận hoàn thành từ /sup/acceptance. Màn Giao đội và Phê duyệt gói thuộc các bước trước.
