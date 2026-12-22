# Nghiệm thu FE Gói sửa chữa và Phê duyệt gói

- Baseline `a3d02d61481d3684c141deeb46bd39fb4cd1af32`, nhánh `integration/hoang-khoa-release`.
- Nguồn thiết kế gồm AGENTS.md, bộ AI Handover và RoadGuard Web SKILL/DESIGN trong repo. Bản cập nhật dùng PageModalSlot, AppDialog, FormControls, ActionButton, PanelKit và icon Lucide hiện có. Giữ Solar Orange Light, Obsidian Dark, Be Vietnam Pro và JetBrains Mono.
- Đối chiếu nghiệp vụ với spec 17_10, OpenAPI, API Catalog và báo cáo Fast Track. Các thao tác ghi trong phiên nghiệm thu này chạy tại fixture localhost:5189. Phiên localhost:5175 dùng WebSession thật để đọc.

## Chức năng và phân quyền

| Entry point và component | PM | Supervisor | Điều kiện và bằng chứng |
| --- | --- | --- | --- |
| `/pm/proposals`, `/sup/proposals` · RepairProposals, ProposalTable | Danh mục theo dự án được cấp quyền, tìm mã/tên và lọc trạng thái | Danh mục theo dự án được cấp quyền | LIVE_READ_VERIFIED cho danh sách hai role. Kiểm tra chức năng phân trang, lọc, đổi project khi request đang chạy và trạng thái lỗi vẫn cần fixture riêng. |
| `/pm/proposals?projectId=&repairPackageId=` và tương đương Sup · ProposalDetailModal | Hồ sơ, hạng mục, phương án, nguồn Defect, kết quả và điểm giao việc | Hồ sơ, nguồn Defect và duyệt từng hạng mục Normal khi đủ điều kiện | LIVE_READ_VERIFIED cho hồ sơ chung và nguồn hạng mục. Luồng ghi trong modal dùng chung SOURCE_VERIFIED. |
| `/{role}/proposals/:id?projectId=&itemId=` · ProposalApprovalDetail | Xem chi tiết trong phạm vi dự án | Xem, duyệt từng hạng mục Normal và duyệt tuần tự các hạng mục chờ duyệt | LIVE_READ_VERIFIED Sup. FIXTURE_VERIFIED thao tác một hạng mục, PM không có hành động duyệt, Fast Track không có hành động duyệt. Duyệt tuần tự và lỗi giữa batch còn cần nghiệm thu. |
| Tạo gói · CreateProposalModal, useRepairProposalsState, ProposalSourcePanel | Chọn dự án, nguồn Defect, tuyến, bộ phân đoạn, phạm vi, phương án và căn cứ | NOT_APPLICABLE | SOURCE_VERIFIED. PM có guard ở service và form. Tạo gói Normal mới trên browser vẫn cần nghiệm thu fixture. |
| Sửa thông tin kế hoạch · PlanningPanel | Theo điều kiện dữ liệu và quyền thao tác hiện hành | Màn đọc | SOURCE_VERIFIED. Mẫu live chỉ đọc. |
| Phạm vi và chuyển nghĩa vụ · ObligationTransferPanel, ResponsibilityItemPanel | Xem/lần theo trách nhiệm theo scope cho phép | Xem theo scope cho phép | SOURCE_VERIFIED. Chưa có mẫu live đầy đủ cho ca chuyển trách nhiệm. |
| Hồ sơ kết quả · RepairSubmissionDetails, RepairItemActions, RepairSafetyPanel | Xem bản nộp, bàn giao giao việc và xử lý theo trạng thái | Đọc bằng chứng, xem lịch sử và đối soát theo quyền | SOURCE_VERIFIED. Giao việc Normal mở theo project/package/item khi ReadyToAssign. Handoff Fast Track kế thừa nghiệm thu trước, phạm vi tại đây dừng ở điểm chuyển module. |
| Thời gian thực hiện, hồ sơ xuất, thông báo · PackageExecutionTimes, RepairExportPanel, NotificationSupervisorPanel | Theo role, scope và điều kiện trên từng panel | Theo role, scope và điều kiện trên từng panel | SOURCE_VERIFIED cho điểm tích hợp. Chưa xác nhận đủ các ca xuất PDF, tải file và điều hướng từ thông báo. |

Normal lấy Defect và vị trí đúng phiên bản, tạo nghĩa vụ sửa chữa chính thức, đề xuất hạng mục rồi chờ Supervisor duyệt. Quyết định phê duyệt ở cấp **hạng mục**. Hạng mục ở ReadyToAssign bàn giao PM giao việc. Fast Track có policy/checklist và điều kiện giao riêng. Hạng mục Fast Track hiển thị theo trạng thái thực tế. Việc giao tạo liên kết sang Field Task, sau đó các luồng hiện trường và nghiệm thu quản lý bản nộp, đánh giá và xác nhận hoàn tất theo trạng thái riêng.

## API và validation

Các URL dưới đây tương đối với `/api/v1`. Dấu `P` là `/projects/{projectId}` và `I` là `P/repair-packages/{packageId}/items/{itemId}`.

| API | DTO, quyền và đối soát |
| --- | --- |
| GET `/auth/web/session`, `/auth/web/csrf`, `/projects` | WebSession và danh mục project theo role. CSRF live trả 200 cho hai phiên thử. |
| GET `P/repair-packages`, `P/repair-packages/{packageId}/items` và `I` | Packages/items theo cursor, ID gốc và trạng thái thực tế. Detail kiểm tra ID, project, version và ETag. GET lifecycle kiểm tra trách nhiệm gốc và hiện tại khi chuyển nghĩa vụ. |
| GET `P/road-coverage`, `P/lifecycle` và API tuyến/bộ phân đoạn | Đọc các phạm vi theo obligationId. Form tạo đối chiếu routeVersion và mốc theo geometry hoặc segment-set được chọn. |
| GET `P/defects`, `P/defects/{defectId}`, GET `I/source-defect` | Danh mục hoặc chi tiết Defect cho PM theo quyền. Cả hai role mở nguồn theo hạng mục bằng ReadItem, kiểm tra Defect ID trả về. Ảnh dùng contentPath được cấp và đọc dưới phiên hiện tại. |
| POST `P/repair-packages` | PM. Body gồm defectId, defectVersion, nghĩa vụ FORMAL_REPAIR, scope và lý do. CSRF, Idempotency-Key, If-Match mạnh lấy từ Defect đã xác minh. Lưu receipt, đọc GET danh mục trước khi đề xuất. |
| POST `P/repair-packages/{packageId}/items` | PM. Body Normal gồm obligationId, mode, repairPlan, checklistVersion, reason. Lấy obligationId và If-Match theo receipt gói. Đối soát GET danh sách hạng mục. Fast Track dùng pipeline và chính sách riêng. |
| POST `I/approve`, GET `I`, `I/history` | Supervisor với Normal AwaitingApproval. Body reason. Đọc version, gửi CSRF, If-Match mạnh và Idempotency-Key. Sau receipt, chỉ đọc GET đối chiếu ID, version và ReadyToAssign. |
| GET/PUT planning cấp gói hoặc hạng mục | Thông tin kế hoạch gói/hạng mục. PUT dùng Idempotency-Key và If-Match. SOURCE_VERIFIED. |
| Eligibility, bản nộp hiện hành, nghĩa vụ an toàn, xuất hồ sơ | Điểm tích hợp từ các panel chi tiết. Xuất PDF qua tạo job, đọc trạng thái rồi tải content. Kiểm chứng browser đầy đủ còn mở. |

| Form | Trường và kiểm tra |
| --- | --- |
| PM tạo gói | Dự án theo catalog hiện tại. Defect thuộc cùng project và routeVersion, có version/ETag khớp. Bộ phân đoạn tham chiếu phải được đọc trong phạm vi công bố. Mốc đầu/cuối bắt buộc, số hữu hạn và nằm trong biên từ geometry hoặc segment-set. Mốc cuối lớn hơn đầu, offset cuối lớn hơn đầu. Phương thức thuộc Normal/Fast Track. Lý do, phương án và phiên bản checklist phải có giá trị sau trim. Preflight kiểm tra điều kiện nghĩa vụ trước ghi. Lỗi từng trường và focus còn cần chạy browser cho toàn form. |
| Supervisor duyệt nhanh | Lý do bắt buộc sau trim. Lỗi trống có focus, aria-invalid và aria-describedby. Lỗi server ở trong modal và giữ nội dung. Bảo vệ gửi trùng bằng submit guard và journal theo actor/endpoint. |
| Supervisor duyệt hàng loạt | Lý do bắt buộc. Chỉ lấy hạng mục Normal AwaitingApproval. Mỗi mục dùng version, key và readback riêng, dừng khi gặp lỗi. Chưa xác nhận đủ focus/lỗi giữa batch trên browser. |
| Planning và các panel liên kết | Giữ field, quyền và kiểm tra hiện có. Kiểm chứng từng field error theo response Backend vẫn còn mở. |

## Bản sửa và dữ liệu nguồn

- Sửa thống kê và hành động trên chi tiết trực tiếp để Fast Track hiện đúng trạng thái. Bỏ diện tích 0 m² không có dữ liệu, bounding box minh họa và phạm vi cả gói lặp lại ở từng hạng mục. Cột phạm vi tại chi tiết trực tiếp lấy các khoảng theo đúng nghĩa vụ, hiển thị theo mét. Độ chính xác nguồn và payload giữ theo contract.
- Dùng mã hiển thị có xử lý trùng cho hạng mục và Defect tại bảng chi tiết trực tiếp. Tìm được theo mã hiển thị hoặc chuỗi ID gốc trong dữ liệu đã đọc. Payload, version, key và liên kết dùng ID gốc. Độ phủ clipboard còn cần nghiệm thu.
- Hồ sơ nguồn trực tiếp dùng chung SourceDefectPanel. Hủy request và thu hồi URL ảnh khi đổi hạng mục hoặc unmount. Dùng SVG Lucide tại panel để tên kỹ thuật không xuất hiện nếu font ligature chưa sẵn sàng.
- `FASTTRACK-CONTRACT-001` ghi nhận Supervisor đọc Defect trực tiếp 403 và đọc nguồn hạng mục 200. Lượt hiện tại lặp lại bằng chứng 200 tại cả hai vai trò. Version tuyến và phân đoạn trong response nguồn giữ `CONTRACT_UNVERIFIED`. Mẫu live chưa có ảnh nguồn và map tile để chứng minh hiển thị thực tế.
- Chi tiết trực tiếp tách state theo phiên, dự án, gói và hạng mục từ URL. Sau phê duyệt có đối soát đúng, dùng invalidation của Repair Workflow. Journal có receipt cho phép đối chiếu cả sau F5 khi hạng mục đã rời AwaitingApproval. Scope-switch tại từng thời điểm GET/CSRF/POST vẫn cần nghiệm thu browser riêng.

## Playwright và hình ảnh

| Role | Browser live localhost:5175 | Network |
| --- | --- | --- |
| PM | 24 ảnh, danh sách và chi tiết chung có panel nguồn | 119 response API, CSRF 200, 1 GET nguồn hạng mục 200 |
| Supervisor | 36 ảnh, danh sách, chi tiết chung và chi tiết trực tiếp có trang ảnh nguồn | 131 response API, CSRF 200, 2 GET nguồn hạng mục 200 |

Kiểm tra sáu viewport 1920×1080, 1440×900, 1366×768, 1280×720, 768×1024 và 390×844, hai theme. Các mẫu live ghi nhận ba font Be Vietnam Pro, JetBrains Mono, Material Symbols Outlined, không lỗi JS và không tràn ngang toàn trang. Tổng response trên hai hành trình khác số route. Lượt BEFORE thiếu chi tiết vì điều kiện chờ tiêu đề timeout, nên chưa có phép đối chứng request, byte hoặc thời gian trước/sau cùng độ phủ.

Fixture Supervisor chạy chuẩn bằng CSS và runtime hiện tại. Xác nhận lý do trống giữ focus và gửi 0 POST. Khi trả 412, trường giữ nội dung, request gửi reason đã trim, CSRF, If-Match mạnh và idempotency key. Timeout giữ cùng key. POST có receipt và GET 503 vẫn phục hồi sau F5 bằng GET, với tổng số POST giữ nguyên. Trang nguồn kiểm tra rect trên sáu viewport và hai theme, đóng bằng bàn phím. PM chạy context riêng và kiểm tra đường dẫn trực tiếp không hiện hành động phê duyệt.

Ảnh và log ở thư mục artifact của phiên Codex. BEFORE `repair-packages-before/`, AFTER cuối `repair-packages-final/`, fixture `repair-packages-normal-fixture/`. Mẫu trực quan đã đối chiếu gồm danh sách PM và trang nguồn Supervisor trên mobile.

## Regression và trạng thái

- Typecheck, production build và git diff --check PASS. Build giữ cảnh báo kích thước chunk MapLibre.
- Toàn repo 464/464. Inbox 25/25, Drone/Survey/AI 127/127 và Fast Track 7/7 đối chiếu theo tên ca trong full regression. Focused Repair Packages 2/2.
- **BLOCKED_UAT** cho mutation Backend thật theo phạm vi ủy quyền hiện tại. Trạng thái phần còn mở gồm tạo gói PM mới trên browser fixture, lỗi field server ở toàn bộ form, duyệt batch, đổi phiên/project trong các bước của command, ảnh ngang/dọc thật và tile map, xuất PDF, thông báo và đo network cùng độ phủ. Các ca này chưa có bằng chứng đủ để chốt toàn module.
- **CONTRACT_UNVERIFIED** cho routeVersion và segment của dữ liệu nguồn hạng mục. Danh sách phối hợp BE giữ đủ 12 mục hiện có. Bằng chứng của lượt này bổ sung cho FASTTRACK-CONTRACT-001.

## Nghiệm thu bổ sung theo phạm vi targeted closeout

Đối chiếu tại baseline `55ce7e151135ae68f4681bd509d83a94dcdb2884`. Nhánh integration của fork Khoa trả SHA `dc4a2335f2a41312befc46b16eb483f9512b377f`. HEAD trước bản sửa này đi trước 26, đi sau 0. Ref theo dõi local cũ `2072b9a` cho kết quả 38/0. Chênh lệch 13 so với mốc a3d02d61 gồm commit Repair Packages `55ce7e15` và 12 commit upstream đã được fork cập nhật, thuộc Dự án, Drone/GPS, validation, shell và theme/UI.

| Phạm vi | Trạng thái và bằng chứng |
| --- | --- |
| Hồ sơ nguồn PM và Supervisor | LIVE_READ_VERIFIED. CSRF 200 mỗi vai trò. GET cấp hạng mục `/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/source-defect` trả 200 một lần trên PM và hai lần trên Supervisor. Nút trong hồ sơ chung và chi tiết trực tiếp đều dùng ReadItem. Tooltip trên nút mở hồ sơ được bỏ để không đè header. Bỏ nút đóng trùng với Quay lại. Việt hóa loại, mức độ, trạng thái và lý do thiếu dữ liệu. Bản ghi hiện tại có nhãn riêng, thông tin kỹ thuật nằm trong vùng đối soát. Phân biệt 403, 404, lỗi tải và thiếu ảnh. |
| PM tạo gói Normal | FIXTURE_VERIFIED từ danh sách PM với dự án, Defect, phiên bản tuyến, bộ phân đoạn đã công bố, phạm vi, phương án, checklist và lý do. Lý trình đảo hoặc vượt biên và nghĩa vụ bị từ chối gửi 0 POST. Chuỗi hợp lệ gồm tạo gói, GET danh mục, đề xuất hạng mục và GET trả AwaitingApproval. Cả hai command có CSRF và If-Match mạnh từ nguồn version hợp lệ. Hai command có key riêng. Item 503 thử lại với cùng key, tổng POST gói vẫn là một. Chưa có bằng chứng cho toàn bộ ma trận lỗi từng trường, lỗi version, timeout tạo gói, double submit và dùng lại gói ngoài pipeline theo contract. |
| Supervisor duyệt hàng loạt | FIXTURE_VERIFIED. Form rỗng giữ focus, aria-invalid, aria-describedby và gửi 0 POST. Fixture gồm ba Normal chờ duyệt, một Fast Track và một Normal đã duyệt. 412 giữa lô giữ lý do đã nhập, báo từng kết quả và cho phép tiếp tục mục còn lại. Ca riêng xác minh timeout giữ key, receipt kèm GET 503 được đối soát bằng GET sau F5 rồi chỉ gửi mục còn lại. Mỗi command có version đã xác minh, CSRF và key riêng. Các mục đã đọc lại được cập nhật từ chính response GET xác minh. |
| Ảnh và responsive | LIVE_READ_VERIFIED cho hồ sơ nguồn có dữ liệu mô tả. PM 24 ảnh và Supervisor 36 ảnh trên sáu viewport, hai theme, 0 lỗi JavaScript và 0 tràn ngang toàn trang. FIXTURE_VERIFIED cho form tạo và duyệt ở cùng ma trận, ảnh 1280×720 và 720×1280 cùng retry sau GET 503, cuộn ảnh dọc và Quay lại bằng bàn phím. Dữ liệu ảnh thực tế, phóng ảnh, GIS/tiles và tải ảnh khi đổi hạng mục nhanh còn thiếu bằng chứng. |
| Planning và panel liên kết | SOURCE_VERIFIED. OpenAPI có GET/PUT planning cấp gói và hạng mục. PlanningPanel chưa có entry point trên route hiện tại. Hồ sơ nhận chuyển đọc kế hoạch hạng mục trong ResponsibilityItemPanel. Chuyển nghĩa vụ và hồ sơ nhận chuyển có tab riêng. Chưa có nghiệm thu runtime cho Planning PUT, conflict, scope switch và panel an toàn. |
| Export và notification | SOURCE_VERIFIED. Chi tiết trực tiếp có thao tác xuất PDF theo job. Hồ sơ nhận chuyển có RepairExportPanel cho PM. NotificationSupervisorPanel nối từ chi tiết gói. Còn mở fixture job, download, quyền và handoff có tham số xung đột. |
| Session isolation | SOURCE_VERIFIED cho kiểm tra auth epoch trước và sau khi chờ CSRF, bỏ response phiên cũ và journal phân theo actor. Lô kiểm tra lại epoch trước hạng mục tiếp theo. Chưa chạy fixture đổi tài khoản tại từng điểm GET/CSRF/POST. |
| Mobile Signed Offline | CONTRACT_UNVERIFIED. Tìm theo ba discriminator trong source, tests, generated types và tài liệu FE hiện tại không có kết quả. Chưa có tài liệu BE tại SHA `1591721595c13988aa1960ad16176ece20aa70eb` để đối chiếu đầy đủ. Xác nhận bản nộp chính thức và Late Claims đang đi qua luồng riêng. Không có bằng chứng nghiệm thu cho `NORMAL_OFFLINE_EVIDENCE_V1`, `FT_SIGNED_EVIDENCE_REVIEW_V1` và `FT_RECONCILED_EVIDENCE_REVIEW_V2`. Quyền đọc Late Claims của Supervisor vẫn là `FIELD-CONTRACT-001`. |
| Ghi Backend thật | BLOCKED_UAT theo phạm vi ủy quyền. Tất cả lệnh kiểm thử nghiệp vụ chạy trong fixture. |

Ảnh BEFORE trên baseline trong `repair-packages-final/sup-direct-390-dark.png`. Ảnh AFTER live trong `repair-packages-targeted-closeout/`, kèm `results.json`. Hai ảnh mobile là hai hồ sơ nguồn khác nhau nên chỉ so sánh bố cục và nhãn. Network không được dùng để kết luận cải thiện hiệu năng. Bằng chứng Playwright nằm trong `repair-pm-create-closeout/`, `repair-batch-closeout/`, `repair-batch-readback/`, `repair-targeted-fixture/` và `repair-source-photo-closeout/`.

Typecheck, production build với LAB_CHUNKS=0, regression 464/464 và diff check đạt. Build có cảnh báo kích thước chunk MapLibre. Nhóm chạy riêng gồm 14 ca Repair Packages và Fast Track. Báo cáo phối hợp Backend tiếp tục giữ 12 mục, gồm giới hạn routeVersion/segment của FASTTRACK-CONTRACT-001. Nghiệm thu theo phạm vi bảng trên chưa đủ để chốt toàn module.
