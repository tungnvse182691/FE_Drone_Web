# Nghiệm thu sửa chữa Web PM và Supervisor

Baseline `dcd00e8b68734dc8d981ce1f2f9ef4b4ae5ea0f0`, nhánh `integration/hoang-khoa-release`. Contract Backend được đối chiếu tại `1591721595c13988aa1960ad16176ece20aa70eb`.

## Phạm vi chức năng và phân quyền

| Điểm vào | Component và API | Quyền và điều kiện |
| --- | --- | --- |
| `/pm/acceptance`, `/sup/acceptance` | AcceptanceList. GET projects, repair-packages, planning và items | Project trong phạm vi của phiên. Dữ liệu trạng thái xuất phát từ hạng mục và lịch sử. Tìm kiếm, lọc, phân trang, refresh thuộc phạm vi rà source. |
| `/pm/acceptance/:batchId`, `/sup/acceptance/:batchId` | EvidenceCloseoutDetail. GET item, history, scoped source-task submission và evidence | PM thẩm định Normal/Fast Track. Supervisor xác nhận cuối Normal. PM xác nhận cuối Fast Track. |
| `/pm/field-tasks`, `/sup/field-tasks` | MeasurementsTab và FieldTaskReadDetails. GET field-inspection-tasks, detail, history, latest submission. Đối chiếu binding khi mở chi tiết | PM dùng FIELD review cho MEASURE_ONLY. Hồ sơ sửa chữa dùng formal review. Supervisor đọc. |
| `/sup/field-acceptance`, `/sup/signoff` | Redirect về `/sup/acceptance` | Router hiện hành dùng chung chức năng. Xác nhận cuối hạng mục theo workflow, trạng thái tổng thể lấy từ nguồn Backend tương ứng. |
| Bằng chứng và lịch sử | ComparisonViewer, EvidencePhoto, SubmissionHistoryPanel. GET file metadata/content qua scope, item history, task history | Ảnh thuộc bản nộp, file VERIFIED, đối chiếu checksum và media type. Đọc source-defect theo scope hỗ trợ. |
| Export, notification, deep link | Modal xuất hiện hành và điểm vào theo project/item/task | Đã dùng deep link trực tiếp trong browser fixture. Handoff thực tế từ notification và export chưa được nghiệm thu runtime trong đợt này. |

### Lệnh và validation

- Formal review dùng POST `/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/tasks/{taskId}/attempts/reviews`. Normal và Fast Track cần liên kết nhiệm vụ hiện hành, một intake có hiệu lực và đúng bản nộp. Review chuẩn và SUPPLEMENT dùng `fieldSubmissionId`, `decision`, `reason`. Hạn 2.000 ký tự. SUPPLEMENT yêu cầu nội dung và chờ lần nộp mới.
- Final-confirmation dùng POST `…/items/{itemId}/final-confirmation` với `reason` nhập bởi người thao tác. Hạng mục phải Reviewed và có đúng một review ACCEPT hiện hành khớp attempt và submission. Supervisor thực hiện cho Normal. PM thực hiện cho Fast Track. Confirmed là trạng thái hạng mục.
- Lệnh giữ WebSession, CSRF, Idempotency-Key, strong item If-Match và kiểm tra phiên trước khi gửi. Final-confirmation đọc lại item version sau review và dùng key riêng.
- Offline ACCEPT dùng đúng một basis được Backend đánh dấu eligible. Normal V1 có ba xác nhận. Fast Track V1 có bốn xác nhận và bỏ trường `timingExceptionAcknowledged`. V2 có năm xác nhận, thêm xác nhận ngoại lệ. Các xác nhận mặc định chưa chọn. Lý do Offline phải có ít nhất 10 ký tự chữ hoặc số Unicode, tối đa 2.000 ký tự. Người dùng chọn basis. Service kiểm lại eligibility khi ghi.
- Late Claims giữ nhóm quyết định `ACCEPT_RESULT`, `REQUEST_SUPPLEMENT`, `REJECT`. Phạm vi quyền tại FIELD-CONTRACT-001 được cập nhật từ handoff Backend. Kiểm thử mutation live thuộc BLOCKED_UAT.
- Modal phân biệt giờ server ghi nhận, giờ khai báo, giờ tiếp nhận và đồng bộ, cửa sổ cấp quyền và dữ kiện xác minh. Lịch sử hiển thị căn cứ gắn với review và submission. Chưa đủ ca kiểm chứng attribution người nhập hộ và toàn bộ tổ hợp `currentDecision` theo revision.

## REPAIR-694BED1F

SOURCE_VERIFIED cho lỗi FE. Danh sách trước đây dùng `task.status === 'Submitted'` cho cả đo đạc và sửa chữa. Nút xanh giờ chỉ dành cho MEASURE_ONLY đã có submission ID. Các dòng còn lại mở hồ sơ bằng nút Xem hồ sơ. Chi tiết sửa chữa dùng điều kiện chung cho hiển thị và thao tác, giải thích khi hạng mục chưa đến bước thẩm định hoặc chưa có bản nộp hiệu lực. Điều kiện gắn với dữ liệu đã đọc, tránh GET theo từng dòng danh sách.

PM Kênh Đông có CSRF, login, WebSession và GET projects HTTP 200. Danh sách FIELD theo 11 dự án HTTP 200. Đã thử tìm theo mã hiển thị và đối chiếu danh sách dùng cursor. Nhiệm vụ chưa xuất hiện trong phạm vi trả về. Do đó ID gốc, binding, execution START/FINISH, assignment, attempt, intake, file checksum và `missingReasons` của hồ sơ thực tế còn CONTRACT_UNVERIFIED. Mô tả ảnh AFTER và độ sâu 2 cm xuất phát từ báo cáo của người dùng. Chưa đủ căn cứ kết luận Mobile thiếu lệnh hoặc Backend chuyển trạng thái sai. [Bằng chứng GET](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/repair-acceptance-live-api.json>)

## Kiểm thử và ảnh

- FIXTURE_VERIFIED cho Normal review chuẩn, Normal Supervisor final, Normal Offline V1, Fast Track V1/V2 qua final, F5 sau timeout và F5 sau receipt nhưng GET 503. Replay giữ nguyên body, key và If-Match. Có receipt thì đối soát GET. [Kết quả và payload](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/repair-acceptance-browser-state/results.json>)
- FIXTURE_VERIFIED cho FIELD PM/Supervisor khi task Submitted và item InProgress, Normal thiếu intake, Fast Track mất binding, Normal Supervisor và Fast Track PM gặp review cũ. Sáu ca đều 0 POST nghiệp vụ. [Kết quả trạng thái](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/repair-acceptance-browser-mismatch/results.json>)
- Ảnh form PM/Supervisor Light/Dark tại 1920×1080, 1440×900, 1366×768, 1280×720, 768×1024 và 390×844 trong bộ fixture. Thao tác thật trên mobile xác minh nút Fast Track nhận click sau khi dời toast khỏi lớp thao tác. CDN được cô lập trong fixture. Các icon ở thanh trạng thái và chi tiết đội hiện trường dùng Lucide sẵn có. Đã bỏ khối tên đội lặp trên ảnh và nút Yêu cầu sửa lại bị khóa của Supervisor. Kiểm tra trực quan live và đầy đủ các tổ hợp form trạng thái còn mở. [Ảnh BEFORE](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/repair-acceptance-browser>) · [Ảnh AFTER](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/repair-acceptance-browser-state>)
- Figure 16(a), UI-13, PM Submitted và Figure 16(b), UI-05, Supervisor Reviewed. Hai ảnh dùng cùng package, item và submission fixture, trên `/{role}/acceptance/:batchId`. Cả hai ở Light mode. [Figure 16(a)](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/repair-acceptance-browser-state/figure-16a-ui13-pm-review.png>) · [Figure 16(b)](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/repair-acceptance-browser-state/figure-16b-ui05-supervisor-confirmation.png>)
- Full regression 470/470. TypeScript và production build đạt, có cảnh báo kích thước chunk Vite. `git diff --check` đạt. Baseline và log cohort giữ trong evidence. [Full regression](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/repair-acceptance-regression-state.log>) · [Focused ban đầu](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/repair-acceptance-focused.log>)

## Phần còn mở

- BLOCKED_UAT cho lệnh ghi thật và Browser UAT đủ hai vai trò. Phép đọc live thành công cho phiên PM và danh sách. Chưa đối chiếu các trường Signed Offline trên hồ sơ thực của runtime.
- Chưa đủ browser fixture cho SUPPLEMENT end-to-end, đo đạc đủ điều kiện từ CTA danh sách, thay submission ở giữa thao tác, eligibility lỗi, sai project/duty, session switch tại từng ranh giới, hai tab cạnh tranh, correction/reopen, export, ảnh lỗi/retry và phân trang đủ hai vai trò. Các suite hiện tại và kiểm tra source chỉ là bằng chứng theo phạm vi tương ứng.
- Các mục phối hợp Backend giữ trong [ROADGUARD-BE-VALIDATION-GAPS.md](ROADGUARD-BE-VALIDATION-GAPS.md). Không có số đo hiệu năng so sánh đủ điều kiện trong đợt này.
