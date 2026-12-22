# Nghiệm thu Đo đạc hiện trường

## Phạm vi và phân quyền

| Luồng | PM | Supervisor | Bằng chứng |
|---|---|---|---|
| /pm/field-tasks, /sup/field-tasks | Danh sách, lọc dự án và trạng thái, tìm kiếm, chi tiết | Danh sách và chi tiết trong scope | LIVE_READ_VERIFIED cho danh sách, chi tiết, mở lại deep link, ảnh và clipboard. GET tìm kiếm bằng mã đầy đủ và tiền tố trả đúng hồ sơ ở cả hai vai trò. Ca lọc trạng thái và đổi hồ sơ chưa đủ mẫu. |
| Hồ sơ đo riêng, Normal và Fast Track | Xem nhiệm vụ, ảnh, số đo, thẩm định và lịch sử theo dữ kiện hồ sơ | Đọc trong scope | Một hồ sơ Normal có ảnh trước và sau. Đã bổ sung fixture Normal, Fast Track và ảnh ở bảng đối chiếu cuối. |
| Tạo nhiệm vụ đo riêng | PM theo scope dự án, Defect hợp lệ và bản đồ tuyến | Màn chỉ đọc | Guard hiện có đã rà source. FIXTURE_VERIFIED cho tạo và đọc lại. BLOCKED_UAT cho ghi Backend thật. |
| Phân công, giao lại, hủy và thẩm định | PM theo mode, trạng thái và bản nộp. Nhiệm vụ sửa chữa giao qua Giao đội thi công hoặc Điều phối nhanh | Đọc lịch sử, xử lý nghiệm thu tại menu riêng | Đối chiếu bảng fixture bên dưới. BLOCKED_UAT cho ghi Backend thật. |
| Tái sử dụng ảnh, tác động vị trí và quyền phát hiện | Theo điều kiện từng panel và command | Dữ liệu đọc trong scope được cấp | Đối chiếu bảng fixture bên dưới. BLOCKED_UAT cho ghi Backend thật. |
| Khai báo muộn | Theo quyền và liên kết hạng mục | Đọc nếu endpoint cấp quyền | LIVE_READ_VERIFIED HTTP 200 với một hồ sơ Normal. FIXTURE_VERIFIED cho Normal và Fast Track. CONTRACT_UNVERIFIED cho contract tổng thể. |

## Thông tin trước và sau

| Nhóm | Trước | Sau | Nguồn và ảnh hưởng |
|---|---|---|---|
| Mã nhiệm vụ | Nhãn theo helper, UUID dài ở một số bề mặt | Nhãn ngắn và sao chép đầy đủ trong chi tiết | taskCode từ BE. ID điều hướng giữ nguyên. |
| Ảnh trước và sau | Metadata chồng lên ảnh, hai điểm phóng to | Một nút phóng trên mỗi ảnh. GPS, WGS84, sai số và thời gian nằm dưới ảnh | Evidence hiện hành, giữ cách tải, cache, retry và checksum. |
| Lý trình thực địa | Lặp ở bản nộp, mỗi dòng đo và lịch sử | Một vị trí trong bản nộp. Tọa độ vẫn hiển thị theo từng phép đo | observedChainageMeters giữ nguyên đơn vị. |
| Lý trình dạng Km | Hiện toàn bộ phần thập phân trong form ảnh tái sử dụng | Cắt đúng hai chữ số | Chỉ trình bày chainage_km. |
| Giá trị đo | Hiện giá trị không hữu hạn nếu response bất thường | Hiển thị dấu gạch cho giá trị không hữu hạn, giữ số 0 hợp lệ | Dữ liệu số nguyên bản giữ nguyên. |
| Trạng thái và thẩm định | Trạng thái nhiệm vụ, khiếm khuyết, hạng mục và bản nộp có nguồn riêng | Giữ nguồn và quyết định riêng | Trạng thái sửa chữa hiện hành không được suy từ trạng thái nhiệm vụ. |
| Tham chiếu Field Discovery | Liên kết PM xuất hiện trong chi tiết dùng chung | Liên kết chỉ hiện cho PM. Supervisor giữ định danh trong vùng kỹ thuật | Tab lỗi phát sinh chỉ khả dụng cho PM theo AIReviewInbox. Chưa có hồ sơ live tương ứng để bấm. |
| GUID, phiên bản, hash, bằng chứng | Vùng kỹ thuật mở rộng | Tiếp tục đối soát ở vị trí cũ | Lịch sử và chứng từ không bị loại. |

## Validation và API theo call site

| Call site | API | Guard và đối soát |
|---|---|---|
| fieldTaskService và FieldTasks | GET /projects/{projectId}/field-inspection-tasks | Scope dự án, search và phân trang cursor. |
| fieldTaskReadService | GET /field-inspection-tasks/{taskId}, /history, /submissions/{submissionId}, /evidence/{fileId} và /content | Kiểm tra task, project, version, ETag và liên kết bản nộp. Đọc ảnh theo scope, abort, retry và kiểm tra checksum khi có. |
| fieldCreateCommands | POST /field-inspection-tasks. GET Defect, route geometry và nguồn Dataset khi áp dụng | Defect OPEN, đúng project/version/tuyến, loại đo hợp lệ, Crew trong dự án, deadline hợp lệ và pins nếu bật scope. Idempotency, journal và readback. |
| fieldTaskActions | POST /assign, /reassign, /cancel, /location-impact-decisions | Trạng thái và quyền; lý do, Crew khác người hiện tại và handover theo trường hợp đã bắt đầu. If-Match và idempotency theo command. |
| fieldReviewCommands | POST /reviews | Quyết định CONFIRM, NO_DEFECT hoặc SUPPLEMENT. Lý do và đúng bản nộp/version. Journal, If-Match và readback. |
| acceptanceService | POST /repair-packages/{packageId}/items/{itemId}/tasks/{taskId}/attempts/reviews | Bản nộp khớp liên kết sửa chữa hiện hành. ACCEPT hoặc SUPPLEMENT, lý do khi yêu cầu bổ sung. |
| fieldEvidenceReuseCommands | POST /evidence-reuse | Nguồn và ảnh hợp lệ, lý do, phiên bản; journal và đọc lại tệp liên kết. |
| RepairLateClaimsPanel | GET /repair-packages/{packageId}/items/{itemId}/tasks/{taskId}/late-claims | Cần xác nhận contract Normal/Fast Track. |

Các đường dẫn Field ở bảng dùng prefix /api/v1/projects/{projectId}. HTTP client áp dụng WebSession và CSRF cho lệnh ghi. Độ phủ lỗi browser theo từng lệnh nằm trong bảng nghiệm thu. Modal giả lập Mobile cũ không có caller mở trong source hiện tại, nằm ngoài luồng thao tác được nghiệm thu.

## Browser và quality gates

- PM và Supervisor có session HTTP 200. Đã xác minh mở chi tiết theo URL đầy đủ, sao chép mã đầy đủ, ảnh giải mã được và zoom. Mỗi vai trò có ảnh chi tiết Light/Dark tại 1920x1080, 1440x900, 1366x768, 1280x720, 768x1024 và 390x844. Đã đối chiếu ảnh trước/sau ở 390x844.
- Phạm vi ảnh, trạng thái và recovery đã kiểm tra được liệt kê trong bảng đối chiếu cuối.
- Regression 452/452 ở lượt có test về số 0, số không hữu hạn và định dạng Km. Production build kèm TypeScript thành công sau khi sửa quyền hiển thị liên kết. Các nhóm test chọn theo tên file đạt FIELD 14/14, Inbox 40/40 và Drone/Survey/AI 95/95. Production build sau thay đổi guard đạt, bao gồm TypeScript. Vite có cảnh báo chunk lớn hiện hữu.

## Bằng chứng

- [Ảnh trước](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-measurements-before)
- [Ảnh sau bước sửa runner và trước thay đổi ảnh](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-measurements-live)
- [Ảnh sau và kết quả](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-measurements-final)
- [Hồ sơ phối hợp Backend](ROADGUARD-BE-VALIDATION-GAPS.md)
- [GET tìm kiếm bằng mã đầy đủ và tiền tố](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-measurements-search/results.json)

## Nghiệm thu bổ sung ngày 09/12/2026

Fixture chạy trên cổng 5176, chặn toàn bộ đường gọi Backend thật. Log ghi method, path, query, JSON và header của lệnh ghi fixture. Hồ sơ đọc trên cổng 5175 dùng phiên PM và Supervisor thật.

| Thao tác | Quyền và trạng thái kiểm tra | Bằng chứng |
|---|---|---|
| Phân công | PM, nhiệm vụ đo chưa có Crew | FIXTURE_VERIFIED. Lý do trống khóa nút. Gửi ID Crew đầy đủ và GET đọc lại. |
| Giao lại | PM, nhiệm vụ đo đã bắt đầu, có Crew cũ | FIXTURE_VERIFIED. Loại Crew cũ, gửi phần việc và ID nguồn bàn giao, GET đọc lại. |
| Hủy | PM, nhiệm vụ đo còn mở | FIXTURE_VERIFIED. Lý do chỉ có khoảng trắng khóa nút, GET xác nhận trạng thái hủy. |
| CONFIRM / NO_DEFECT / SUPPLEMENT | PM, bản nộp hiện hành | FIXTURE_VERIFIED. Kiểm tra payload, lý do, CSRF, If-Match mạnh và Idempotency-Key. Các fixture HTTP 400, 403, 404, 409, 412, 422, 428 và 500 giữ lý do và hiển thị mã đối chiếu. HTTP 503 khi đọc lịch sử sau khi nhận biên nhận cho phép đọc lại và chỉ có một POST. |
| VERIFY ảnh hưởng hình học | PM, nhiệm vụ đo có đánh giá hình học | FIXTURE_VERIFIED cho VERIFY. Kiểm tra impactId, lý do và các header lệnh ghi. CONTINUE, STOP và REASSIGN đã qua fixture bổ sung. |
| Giới hạn Supervisor | Deep link chi tiết đo | FIXTURE_VERIFIED cho quyền hiển thị. AUTOMATED_TEST_PASSED cho gọi command tác động vị trí trực tiếp và đổi phiên trong lúc chuẩn bị request. |
| Tạo FIELD | PM, nguồn REPORT KEEP_NEW và Defect OPEN | FIXTURE_VERIFIED. Nút bị khóa khi thiếu dữ liệu. Kiểm tra DTO, múi giờ +07:00, key và GET readback. |
| ACCEPT / SUPPLEMENT sửa chữa | PM, bản nộp hiệu lực từ source-tasks | FIXTURE_VERIFIED với Normal ACCEPT và Fast Track SUPPLEMENT. Kiểm tra DTO, version của hạng mục, đọc lại lịch sử và trạng thái sau ghi. |
| Tái sử dụng ảnh và cấp/thu hồi quyền | PM theo điều kiện nguồn và trạng thái | FIXTURE_VERIFIED cho tái sử dụng, cấp, thu hồi và xung đột thu hồi. Chi tiết ở bảng đối chiếu cuối. |

### Validation theo trường

Tên trường dưới đây dùng tên JSON khi trường xuất hiện trên dây. Phạm vi POST đều thuộc dự án đã chọn. Các điều kiện ở cột FE được xác minh từ source. Ký hiệu API và DTO có trong bảng kế tiếp.

| Form | Trường, kiểu và sự hiện diện | Contract, validation FE và liên trường | Guard, xử lý lỗi và bài kiểm tra |
|---|---|---|---|
| Tạo đo | defectId UUID, defectVersion chuỗi, routeVersionId UUID | Có đủ cả ba. Defect OPEN và cùng dự án/tuyến. | PM. Sai định danh hoặc version dừng khi đọc trước ghi. SOURCE_VERIFIED. |
| Tạo đo | assignedToUserId UUID | Bắt buộc, Crew ACTIVE trên dự án. | Đối chiếu danh sách thành viên trước POST. SOURCE_VERIFIED. |
| Tạo đo | requiredMeasurementType số nguyên | Mã 1–6. Số 0 bị loại cho nhiệm vụ mới. | Kiểm tra trong form và command. SOURCE_VERIFIED. |
| Tạo đo | dueAt datetime | Bắt buộc. Nhập UTC+07:00, chuyển thành chuỗi có múi giờ để gửi. | Hiển thị lỗi theo trường từ phản hồi được nhận dạng, giữ input để sửa. SOURCE_VERIFIED. |
| Tạo đo | instructions chuỗi tùy chọn, measurementScope chuỗi JSON | Kiểm tra chỉ dẫn đã ghép tối đa 1.000 ký tự. Scope ghi dạng object JSON. | Command chặn scope journal cũ sai dạng và giữ key/body để đối chiếu. SOURCE_VERIFIED. |
| Tạo đo | segmentSetId UUID tùy chọn, crsProfileRevisionId UUID hoặc null | Chọn bộ phân đoạn khi bật phạm vi, kiểm tra published và hash. CRS đọc từ geometry của tuyến. | Dừng khi reference thay đổi trước ghi. SOURCE_VERIFIED. |
| Tạo đo | sourceKind chuỗi, surveyId UUID tùy nguồn, purpose enum | Giá trị tự dựng từ nguồn KEEP_NEW đã đối chiếu. Survey cần ID từ Dataset. Purpose PRE_MEASUREMENT. | Journal và đối chiếu receipt với GET. SOURCE_VERIFIED. |
| Giao, giao lại, hủy | reason chuỗi, assignedToUserId UUID khi giao | Lý do đã trim phải có. Form giới hạn nhập 2.000 ký tự. Không chọn Crew đang nhận việc khi giao lại. | PM, nhiệm vụ đo còn mở. HTTP 409 field_submission_review_required mở bước đọc bản nộp. FIXTURE_VERIFIED cho happy path và lý do trống. |
| Giao lại hoặc hủy | handover object theo điều kiện | Có khi đã bắt đầu. performedPortionState là NONE/PARTIAL/CAPTURED_INTAKE/UNKNOWN, summary phải có, startOriginId và submissionIds lấy từ hồ sơ, recipientUserId lấy từ Crew hoặc null khi hủy. | Command xây payload từ hồ sơ, giữ journal khi chưa xác nhận được. FIXTURE_VERIFIED cho giao lại đã bắt đầu. |
| Thẩm định đo | submissionId UUID, decision enum, reason chuỗi | ID của bản nộp hiện hành, CONFIRM/NO_DEFECT/SUPPLEMENT, lý do bắt buộc với form đang chạy. | PM, kiểm tra version, journal và GET lịch sử. FIXTURE_VERIFIED với 412 và lỗi đọc lại 503. |
| Ảnh hưởng vị trí | impactId UUID, action enum, reason chuỗi | Chọn ảnh hưởng từ danh sách GET. VERIFY/CONTINUE/STOP/REASSIGN, lý do phải có. | Guard PM và phiên làm việc. Lỗi hiển thị từ exportError. FIXTURE_VERIFIED cho VERIFY. |
| Ảnh hưởng vị trí | assignedToUserId UUID và handover object theo điều kiện | Crew khi REASSIGN. Bàn giao khi đã bắt đầu và chọn REASSIGN hoặc STOP. | Đọc lại task sau quyết định. Chưa có fixture lỗi, retry hoặc đối soát receipt độc lập. |
| Thẩm định sửa chữa | fieldSubmissionId UUID, decision enum, reason chuỗi | Bản nộp khớp task, package và item hiện hành. ACCEPT/SUPPLEMENT. DTO giới hạn reason 2.000 ký tự, bổ sung phải có căn cứ. | PM, dùng phiên bản item, journal và GET lịch sử. SOURCE_VERIFIED. |
| Tái sử dụng bằng chứng | fileId và sourceEvidenceId UUID, sourceKind chuỗi, expectedChecksum chuỗi | Dùng file được phép đọc và checksum kiểm tra theo nguồn, giữ đủ ID để đối soát. | PM, kiểm tra version, journal, GET tệp liên kết. SOURCE_VERIFIED. |
| Tái sử dụng bằng chứng | reason chuỗi | Trim, phải có, tối đa 2.000 ký tự trên form. | Nút khóa khi thiếu ảnh/lý do. SOURCE_VERIFIED. |
| Cấp quyền Field Observation | assignmentId, policyRevisionId và segmentId UUID | Phân công còn hiệu lực, chính sách đã công bố và phân đoạn trên tuyến đã chọn. | PM, kiểm tra command và hiển thị lỗi trên form. SOURCE_VERIFIED. |
| Cấp quyền Field Observation | scope object gồm physicalRoadId, routeVersionId, segmentSetId, layoutRevisionId và slabId có thể null, fromMeters, toMeters, offsetFromMeters, offsetToMeters | ID tuyến phải có. Lý trình hữu hạn, toMeters lớn hơn fromMeters. | Chặn khoảng không hợp lệ trước ghi. SOURCE_VERIFIED. |
| Cấp quyền Field Observation | startsAt và endsAt datetime, repairPlan chuỗi | Hai mốc hợp lệ, end sau start, chuẩn hóa ISO. Phương án phải có, tối đa 2.000 ký tự. | PM, giữ dữ liệu form khi có lỗi. SOURCE_VERIFIED. |
| Thu hồi quyền | grantId UUID, reason chuỗi | Lý do trim, 1–2.000 ký tự. If-Match mạnh từ grant. | PM. SOURCE_VERIFIED. |

### API ghi theo method

Prefix là /api/v1/projects/{projectId}. Các suffix dưới task đo dùng /field-inspection-tasks/{taskId}.

| Method và đường dẫn | DTO | Đọc lại và header |
|---|---|---|
| POST /field-inspection-tasks | FieldTaskCreateInput | GET task. CSRF và Idempotency-Key. Defect version nằm trong body. |
| POST /assign | FieldTaskActionInput | GET task. CSRF, Idempotency-Key, If-Match của task. |
| POST /reassign | FieldTaskActionInput | GET task, có thể đối chiếu GET history bằng assignment ID. Cùng header assign. |
| POST /cancel | FieldTaskActionInput | GET task và trạng thái CANCELLED. Cùng header assign. |
| POST /reviews | FieldReviewInput | GET task và history. Cùng header assign. |
| POST /location-impact-decisions | FieldLocationImpactActionInput | Tải lại chi tiết sau thành công. Cùng header assign. |
| POST /evidence-reuse | FieldEvidenceReuseInput | GET /evidence/{fileId}. Cùng header assign. |
| POST /observation-grants | CreateFieldObservationGrantInput trong FE | GET /observation-grants để đọc lại danh sách. CSRF và Idempotency-Key. |
| POST /observation-grants/{grantId}/revoke | reason | Danh sách quyền và biên nhận. CSRF, Idempotency-Key, If-Match của grant. |
| POST /repair-packages/{packageId}/items/{itemId}/tasks/{taskId}/attempts/reviews | RepairAttemptReviewInput | GET item và history. CSRF, Idempotency-Key, If-Match của item. |

OpenAPI ghi 400, 401, 403, 404, 409, 415, 428 và 500 cho nhóm cập nhật nhiệm vụ. Các ca trả lỗi fixture kiểm tra ứng xử của FE theo phản hồi được định nghĩa trong bài test. Chưa có thực nghiệm đầy đủ theo từng endpoint cho 400, 401, 403, 404, 409, 422, 428, timeout và 5xx. Mutation trên Backend thật ở trạng thái BLOCKED_UAT.

### Bằng chứng và các mục còn mở

- Inbox 25/25 và Drone/Survey/AI 127/127 khớp từng tên ca trong TAP baseline. Các số 40 và 95 xuất phát từ lựa chọn file khác. Toàn repo 453/453 gồm test mới cho guard tác động vị trí.
- Đã cuộn tới nút gửi kết quả thẩm định ở sáu viewport Light/Dark. Các form bổ sung có số liệu ở bảng đối chiếu cuối.
- [Kết quả và request Playwright](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-fixture/results.json)
- [Ảnh form mobile Light](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-fixture/review-390-light.png) · [Ảnh form mobile Dark](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-fixture/review-390-dark.png)
- [Regression toàn repo](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-all.log) · [Inbox](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-inbox.log) · [Drone/Survey/AI](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-drone.log)


## Kết quả kiểm thử trên bản build mới nhất

| Ca kiểm thử | Kết quả |
|---|---|
| Tái sử dụng ảnh phản ánh | FIXTURE_VERIFIED. Chọn và giải mã ảnh JPEG, tính SHA-256 từ ảnh, kiểm tra đủ ID, body và header. GET tệp liên kết trả VERIFIED và checksum khớp biên nhận. |
| Đọc lại ảnh sau HTTP 503 | FIXTURE_VERIFIED. Giữ lý do và đọc lại thành công với tổng cộng một POST. |
| Quyết định ảnh hưởng vị trí | FIXTURE_VERIFIED cho VERIFY, CONTINUE, STOP và REASSIGN. STOP/REASSIGN dùng đủ origin ID, submission ID và người nhận theo quyết định. |
| Cấp và thu hồi quyền Fast Track | FIXTURE_VERIFIED. Ngày kết thúc trước ngày bắt đầu bị chặn trước POST và giữ phương án đã nhập. Bấm hai lần gửi đúng một POST cho mỗi thao tác. Đối chiếu UTC, đầy đủ ID, CSRF, idempotency, If-Match lúc thu hồi và GET danh sách. |
| PM thẩm định kết quả đo trên mobile | FIXTURE_VERIFIED trên 390×844 Dark trong phiên Chrome riêng, cuộn tới nút gửi và đọc lại thành công. Lượt tổng hợp ghi nhận Chrome renderer crash ở tổ hợp cuối sau khi đã chụp 11 tổ hợp. |

Lỗi gửi trùng cấp quyền được tái hiện trước bản vá bằng hai POST trong cùng một lượt xử lý sự kiện. Panel dùng useSubmitGuard cho cấp và thu hồi, nhả chốt trong finally để tiếp tục thao tác sau lỗi.

| GET bổ sung | Dữ kiện đã đối chiếu |
|---|---|
| /api/v1/projects/{projectId}/defects/{defectId}/sources | REPORT liên kết Defect, Case, Report và ảnh gốc. |
| /api/v1/cases/{caseId}/reports | ID phản ánh, fileVersion, evidenceId và contentPath khớp nguồn. |
| /api/v1/cases/{caseId}/reports/{reportId}/evidence/{evidenceId}/content | JPEG và ETag của tệp. |
| /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/evidence/{fileId} | Trạng thái VERIFIED và checksum sau ghi. |
| /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/observation-grants | Đọc lại sau cấp và thu hồi. |
| /api/v1/projects/{projectId}/repair-policies và /repair-policies/revisions/{revisionId} | Chính sách đã công bố với ID và ETag. |
| /api/v1/projects/{projectId}/work-package, /road-sections/{sectionId}/versions/{routeVersionId}/segment-sets và /geometry-package | Tuyến hiện hành, bộ phân đoạn đã công bố và segment đúng scope. |

Toàn repo 453/453, Inbox đúng cohort 25/25, Drone/Survey/AI đúng cohort 127/127. TypeScript và production build với LAB_CHUNKS=0 đạt. Vite phát cảnh báo kích thước chunk. Playwright có 30 ca đạt qua các lượt, gồm một ca chạy lại sau Chrome renderer crash. Các ca bổ sung và giới hạn được ghi ở bảng đối chiếu cuối. Ghi trên Backend thật ở trạng thái BLOCKED_UAT.

- [Network và kết quả Command](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-extension/results.json)
- [Chạy lại 390×844 Dark](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-mobile-recheck/results-selected.json)
- [Ảnh form 390×844 Dark](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-mobile-recheck/review-390-dark.png)
- [Regression đầy đủ](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-all-verified.log)
- [TypeScript và production build](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-build.log)

## Đối chiếu cuối ngày 09/12/2026

| Phạm vi | Mức xác minh và kết quả |
|---|---|
| Đọc Đo đạc và Điều phối nhanh | LIVE_READ_VERIFIED trên build cố định với cùng tài khoản và hồ sơ. PM có 6 request danh sách, 16 chi tiết, 15 Điều phối nhanh. Supervisor có 5, 17 và 7. Tập method, path, query, body, header nghiệp vụ và status khớp trước/sau trong từng mẫu. |
| Phân công, giao lại, hủy, NO_DEFECT, SUPPLEMENT | FIXTURE_VERIFIED trước/sau. Mỗi luồng có 23 request khớp. POST giữ path và ID đầy đủ, body, CSRF và If-Match mạnh. Hai phiên sinh UUID idempotency riêng. |
| Thu hồi quyền sau HTTP 409 | FIXTURE_VERIFIED. Giữ lý do, GET lại grant và chỉ gửi lại khi người dùng bấm với version mạnh đã đọc lại. |
| Ảnh và phép đo | FIXTURE_VERIFIED cho PM và Supervisor. JPEG trả 503 rồi tải lại, đổi ảnh ngang sang dọc cập nhật GPS và đặt lại zoom, thiếu ảnh AFTER, tệp đính kèm thiếu file và bản nộp có ba phép đo. |
| Khai báo muộn Normal và Fast Track | FIXTURE_VERIFIED cho list, detail, bằng chứng và đối soát đầy đủ ID/hash đã ký. PM có backlink Field Discovery đầy đủ ID. Supervisor xem hồ sơ ở chế độ đọc. |
| Quyết định khai báo muộn | FIXTURE_VERIFIED cho REQUEST_SUPPLEMENT, REJECT, ACCEPT_RESULT. ACCEPT_RESULT yêu cầu đủ ba xác nhận riêng. Đối chiếu payload và GET readback, hai lần bấm chỉ gửi một POST. |
| Responsive | FIXTURE_VERIFIED Light/Dark tại 1920×1080, 1440×900, 1366×768, 1280×720, 768×1024, 390×844. Kiểm tra cuộn tới hành động cuối cho tạo, phân công, giao lại, hủy, thẩm định sửa chữa, tái sử dụng ảnh, tác động vị trí REASSIGN, cấp/thu hồi quyền và ACCEPT_RESULT. Thao tác thu hồi được kiểm tra trong cùng ca với cấp quyền. |
| Phiên và timeout khi thẩm định đo | FIXTURE_VERIFIED. Mutation 401 kiểm tra lại WebSession, hiển thị lỗi, giữ lý do và chỉ ghi một POST. Timeout 15 giây giữ lý do và journal. Khi người dùng chủ động đối chiếu, lần gửi lại dùng nguyên path, body, CSRF, If-Match và Idempotency-Key. |
| Lỗi riêng từng lệnh | FIXTURE_VERIFIED. Assign 428 lưu lý do trong journal và chuyển sang đối soát. Bấm đối soát gửi lại đúng request cũ và GET xác nhận. Reassign 409 field_submission_review_required đọc bản nộp, mở bước thẩm định và giữ một POST phân công. Repair ACCEPT 403 giữ ghi chú. Impact REASSIGN 409 giữ lý do và tóm tắt bàn giao. |
| Regression | AUTOMATED_TEST_PASSED toàn repo 453/453. Inbox 25/25 và Drone/Survey/AI 127/127 khớp cohort baseline theo từng tên ca. TypeScript và production build với LAB_CHUNKS=0 đạt. Vite cảnh báo kích thước chunk. |

### API và validation khai báo muộn

Các đường dẫn trong bảng có tiền tố `/api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}`.

| Method và đường dẫn | DTO hoặc trường | Điều kiện và bằng chứng |
|---|---|---|
| GET /tasks/{taskId}/late-claims | LateClaimListResponseDto | Đọc theo phạm vi task liên kết với item, dùng ID đầy đủ. LIVE_READ_VERIFIED HTTP 200 cho một hồ sơ Normal. Contract tổng thể vẫn CONTRACT_UNVERIFIED. |
| GET /tasks/{taskId}/late-claims/{claimId} | LateClaimDetailDto | Đối soát claim và version. Vùng tham chiếu giữ ID/hash nguồn. FIXTURE_VERIFIED. |
| GET /source-tasks/{taskId}/evidence/{fileId} và /content | LateClaimEvidenceMetaDto và Blob | Kiểm tra file theo nguồn của task. FIXTURE_VERIFIED. |
| POST /tasks/{taskId}/late-claims/{claimId}/decisions | LateClaimDecisionRequest | PM trong scope hồ sơ. `decision` là REQUEST_SUPPLEMENT, REJECT hoặc ACCEPT_RESULT. `reason` là chuỗi bắt buộc, trim từ 1 đến 2.000 ký tự. `evidenceReviewed`, `originalTimeUnverifiedAcknowledged`, `noRetroactiveAuthorityAcknowledged` đều phải là true cho ACCEPT_RESULT. CSRF, Idempotency-Key và If-Match mạnh. Journal và GET đọc lại. FIXTURE_VERIFIED. |

### Phạm vi còn mở

- Ghi Backend thật ở mức BLOCKED_UAT. FIELD-CONTRACT-001 vẫn CONTRACT_UNVERIFIED. Backlink fixture xác minh đường dẫn Field Discovery theo scope. Contract xác thực dữ liệu khi gửi từ Field Discovery cần nguồn Backend chính thức.
- Đã kiểm tra hành động cuối của các form ở sáu kích thước. Bố cục ba ô xác nhận và submit tại từng kích thước chưa có đủ bằng chứng. Ma trận lỗi theo từng endpoint, focus lỗi đầu tiên và mọi tổ hợp đổi phiên còn mở ở những ca chưa nêu.
- Tìm kiếm tiền tố bằng API chỉ được quan sát trên một hồ sơ live. Bộ đối chứng Network sử dụng cùng bản ghi và mỗi vai trò riêng.

- [Network live trước/sau](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/display-code-network-live.json) · [POST baseline](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-field-compare-baseline/results-selected.json) · [POST hiện tại](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-field-compare-current/results-selected.json)
- [Grant 409](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-grant-conflict/results-selected.json) · [Ảnh và GPS](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-media/results-selected.json) · [Khai báo muộn đọc](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-late/results-selected.json) · [Khai báo muộn ghi](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-late-write/results-selected.json)
- [Responsive Light](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-forms/results-light.json) · [Responsive Dark](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-forms/results-dark.json) · [Phiên và timeout](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-session-timeout/results-selected.json)
- [Regression 453/453](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-verification.log) · [Build](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-build-verified.log)
- [Lỗi và recovery riêng từng lệnh](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-command-errors/results-selected.json)

## Chốt kiểm chứng FE ngày 09/12/2026

| Luồng | Kết quả |
|---|---|
| Tạo nhiệm vụ đo | FIXTURE_VERIFIED. Hạn trong quá khứ hiện lỗi tiếng Việt, liên kết lỗi với input và đưa focus về trường hạn. Giữ ghi chú và gửi 0 POST đến khi hạn hợp lệ. Sau khi sửa, gửi đúng payload và đọc lại hồ sơ. Cách xử lý lỗi hạn từ server dùng cùng trường và focus sau khi form hết trạng thái đang gửi. |
| Cấp quyền theo chuyến | FIXTURE_VERIFIED. Thời hạn đảo và khoảng lý trình đảo đưa focus về trường kết thúc tương ứng. Đổi trường bắt đầu kiểm tra lại lỗi. Giữ phương án sửa chữa, gửi 0 POST khi sai và gửi một POST khi bấm xác nhận hai lần với dữ liệu hợp lệ. |
| Ba xác nhận khai báo muộn | FIXTURE_VERIFIED tại 390×844 và 768×1024 ở cả Light/Dark. Mỗi ô bắt đầu bỏ chọn, nhãn có thể thao tác. Nút gửi chỉ mở sau xác nhận thứ ba và khóa lại khi bỏ chọn. Payload có đủ ba giá trị và GET đối chiếu quyết định. |
| Thẩm định đo và recovery | FIXTURE_VERIFIED cho 412 và lỗi GET lịch sử sau receipt. Giữ lý do khi 412. Khi có receipt, thao tác đọc lại dùng GET và tổng số POST giữ ở một. Bằng chứng cho 401, timeout, 428, 409 và chống gửi trùng ở bảng đối chiếu phía trên. |
| Đổi phiên và bổ sung recovery | AUTOMATED_TEST_PASSED cho chặn lệnh tác động vị trí sau đổi phiên trong lúc chuẩn bị request. Browser đã xác minh ba trường hợp đổi tài khoản và năm trường hợp khôi phục như ghi dưới bảng. |
| Live PM/Supervisor | LIVE_READ_VERIFIED cho các ca trước đó có dữ liệu thật ở bảng trên. Lần thử trước trả HTTP 502. Lần kiểm tra lại trả HTTP 200 ở cả localhost:5175 và upstream. Ghi nghiệp vụ thật vẫn BLOCKED_UAT. |
| Quality gates | AUTOMATED_TEST_PASSED 454/454 toàn repo, Inbox 25/25, Drone/Survey/AI 127/127. TypeScript đạt qua tsc -b trong production build. Build production thành công, có cảnh báo kích thước chunk của Vite. |

Còn thiếu nghiệm thu focus và ARIA theo từng trường ở tái sử dụng ảnh, quyết định ảnh hưởng hình học và khai báo muộn. Các ca ghi thật chưa có fixture được cấp quyền. Trạng thái toàn module vẫn chờ các ca này.

- [Ảnh ba xác nhận trên mobile Dark](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-closeout-browser/acknowledgements-390-dark.png) · [Ảnh tablet Light](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-closeout-browser/acknowledgements-768-light.png)
- [Automated regression](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/closeout-tests-final.log) · [Production build](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/closeout-build.log)

### Bằng chứng bổ sung

- FIXTURE_VERIFIED trên Chromium cho đổi phiên trong lúc giữ GET chi tiết, giữ POST đã phát đi và giữ bước CSRF trước POST. Phiên mới không nhận dữ liệu/cache, journal hoặc thông báo thành công của phiên cũ. Một POST đã phát đi vẫn xuất hiện đúng một lần trong log. [Session isolation](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-session-isolation-final.json)
- FIXTURE_VERIFIED cho timeout chưa có biên nhận ở tạo nhiệm vụ và quyết định khai báo muộn. POST thứ hai chỉ xảy ra sau thao tác chủ động và giữ nguyên payload, key và version áp dụng. Khi đã có biên nhận và GET lỗi 503, đối chiếu tiếp chỉ gọi GET, kể cả khi tải lại riêng đã thấy hồ sơ chuyển sang trạng thái kết thúc. [Bốn ca khôi phục](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-recovery-trace/results-undefined.json) · [Ca đọc sau trạng thái kết thúc](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-recovery-trace/results-dark.json)
- FIXTURE_VERIFIED cho lỗi quyết định/lý do thẩm định và Crew/tóm tắt/lý do giao lại. Browser kiểm tra lỗi theo trường, focus, ARIA, giữ input và 0 POST khi sai. Khi giao lại hợp lệ, có một POST đúng Crew, tóm tắt và lý do, sau đó GET đối chiếu. HTTP 422 fixture map lỗi về ô lý do, journal bị từ chối giữ dữ liệu theo chính sách hiện tại. Tái sử dụng ảnh và quyết định STOP/REASSIGN đã có bằng chứng chặn dữ liệu thiếu và gửi đúng payload khi đủ. [Validation Chromium](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-review-validation/results-undefined.json)
- [Automated tests 454/454](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-remaining-final-tests.log) · [Inbox 25/25](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-inbox.log) · [Drone/Survey/AI 127/127](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-drone.log) · [TypeScript và build](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-remaining-final-build.log)

## Bổ sung kiểm chứng bàn giao Fast Track

Playwright trên cổng fixture riêng kiểm lại đường dẫn từ Fast Track sang Field Tasks, cấp và thu hồi quyền, conflict, khai báo muộn PM và Supervisor, ảnh và quyết định bản nộp. FIELD-CONTRACT-001 tiếp tục ở mức CONTRACT_UNVERIFIED. [Nghiệm thu Fast Track](FAST-TRACK-ACCEPTANCE.md)
