# Nghiệm thu Survey AI Review — PM và Supervisor

Baseline 1801a78c5ec33a8fb2082ee54eeeeddb5a9887a1. Branch integration/hoang-khoa-release. Backend thật qua http://localhost:5175, ngày 2026-12-09. Mỗi vai trò dùng một browser context. Runner chặn các thao tác ghi nghiệp vụ.

## Function Inventory và quyền

| Luồng | Route và entry point | Component / service | PM | Supervisor | Bằng chứng |
| --- | --- | --- | --- | --- | --- |
| Danh sách đợt bay, lọc và chi tiết PLAN/TASK | /pm/surveys, /sup/surveys | SurveyRequests, SurveyCard, SurveyRecordDetailModal, surveyPlanningService | Đọc trong scope | Đọc trong scope | LIVE_READ_VERIFIED cho danh sách và API. Hành vi modal AI còn mở |
| Theo dõi job và chọn kết quả từ bản nộp | Chi tiết TASK, SurveyDatasetPanel → AiRunTracker → /pm/surveys/:id?dataset&work&job | aiRunDetailService, surveyDatasetService | Đọc trạng thái. Nút mở khi job SUCCEEDED | Tracker của PM không áp dụng. Đường dẫn đọc review riêng theo scope | LIVE_READ_VERIFIED cho CTA của job thành công. Polling và nhánh xử lý đang chạy ở mức SOURCE_VERIFIED |
| Canvas và deep link | /{role}/surveys/:id, /{role}/surveys/:id/review, /{role}/drone-mission[/:id] | DroneMissionAIReview, MissionHeader, surveyService, aiReviewQueries | Đọc, chọn finding và mở tác vụ theo quyền | Đọc, không có action quyết định | LIVE_READ_VERIFIED cho deep link có dataset/work/job hợp lệ |
| Danh sách, chi tiết, thống kê | Canvas → MissionTriageList, MissionQualitySection | progressiveDetectionReview, useDroneMissionReview | Đọc trang và facts, quyết định hiện hành nếu được phép | Đọc trang và facts trong scope | LIVE_READ_VERIFIED cho dữ liệu thật. Regression kiểm tra thống kê một phần và phân trang |
| Video, timeline, ảnh và bằng chứng | Canvas → MissionViewer, MissionViewport, MissionScrubber, DetectionFrame | surveyService, media readers | Đọc và tương tác | Đọc và tương tác | LIVE_READ_VERIFIED cho video xuất hiện. Độ chính xác frame, seek và ảnh lỗi chưa nghiệm thu đầy đủ |
| GIS và nguồn vị trí | Canvas → Bản đồ GIS, thông tin finding | MissionViewer, detectionLocation, DefectDetailVerify | Đọc tọa độ và nguồn có sẵn | Đọc tọa độ và nguồn có sẵn | SOURCE_VERIFIED cho provenance. Cần đối chiếu marker, tile, lý trình, phiên bản hình học với dữ liệu gốc |
| Quyết định, đối chiếu và phục hồi | Canvas → DefectDetailVerify/DefectVerifyForm, modal đối chiếu. Liên kết ảnh đa kỳ từ PM | surveyService, candidate decision journal | KEEP_NEW, REJECT, LINK_EXISTING theo điều kiện | NOT_APPLICABLE cho thao tác ghi. Nút và command được chặn theo source | SOURCE_VERIFIED cho guards. UAT ghi và lỗi còn mở |
| Tham chiếu Defect và ảnh đa kỳ | /pm/defects/:id/verify-a và verify-b | DefectVerifyHeader, DefectDetailVerify | Mở từ liên kết được render khi đủ điều kiện | Nút chuyển giao PM không áp dụng | SOURCE_VERIFIED. Chưa xác minh handoff từng finding |
| Loading, empty, error, retry | Canvas và các pane | ErrorState, progressive readers | Có trạng thái và retry theo nguồn | Có trạng thái và retry theo nguồn | LIVE_READ_VERIFIED cho lỗi 404 của deep link cũ. Chưa chạy ma trận lỗi và retry đầy đủ |

Project scope đi từ danh sách dự án được cấp quyền và được kiểm lại bằng quan hệ project → task → dataset → work → job/attempt → finding. Tất cả lookup và payload nghiệp vụ dùng ID gốc.

## API và validation

Các đường dẫn dưới đây dùng prefix /api/v1. GET dùng WebSession và AbortSignal khi đi qua reader của canvas. 401, 403, 404 và lỗi transport là các nhánh đọc riêng. Query và DTO chi tiết lấy từ OpenAPI, API catalog và service hiện hành.

| Method và path | DTO, query hoặc body | Quyền, validation và retry |
| --- | --- | --- |
| GET /projects/{projectId}/survey-plans, /survey-tasks | Danh sách theo project, cursor/limit | PM/Sup. Giữ scope project khi chuyển nhiệm vụ |
| GET /survey-tasks/{taskId}, /survey-tasks/{taskId}/datasets, /datasets/{datasetId} | Task, danh sách bản nộp, dataset/version | PM/Sup. Đối chiếu cả ID task và dự án của dataset. Retry GET khi bootstrap lỗi |
| GET /projects/{projectId}/ai-videos | datasetId, offset, limit. Work, job, currentAttemptId, sourceVideoFileId | PM/Sup theo scope đọc. Chặn work sai job, thiếu source, trùng ID và trang không tiến triển |
| GET /processing-jobs/{jobId} | Job status và kết quả | Tracker PM. Đối chiếu ID. Polling dừng khi terminal hoặc đạt giới hạn |
| GET /projects/{projectId}/ai-jobs/{jobId}/detections | offset, limit. jobId, attemptId, items, hasMore | PM/Sup. Kiểm attempt, phân trang đúng giới hạn, không cho trùng detectionId |
| GET /projects/{projectId}/ai-candidates/{detectionId} | Facts, disposition, frame, GPS, source version | PM/Sup trong scope. Dữ liệu chưa tải mang trạng thái riêng. Ưu tiên finding đang chọn và hủy theo scope |
| GET /projects/{projectId}/candidate-decisions/{decisionId} và /candidate-decisions | Quyết định theo ID hoặc sourceKind/sourceId | Đường đọc quyết định PM theo source. Dùng để xác minh disposition và readback |
| GET /projects/{projectId}/candidates và /defects/{defectId} | Ứng viên đối chiếu, hồ sơ và version của đích | PM khi kiểm tra đích. Kiểm dự án, ID, version trước khi ghi |
| GET /files/{fileId}, /content và /preview | Metadata, Range content, trạng thái preview | PM/Sup theo quyền. Đối chiếu ID, VERIFIED, media type, version và kích thước |
| POST /projects/{projectId}/candidate-decisions | AI_DETECTION, sourceId, decision, reason, classification hoặc đích theo quyết định | PM. WebSession, CSRF, Idempotency-Key. Journal giữ body/key. Sau receipt dùng GET theo scope để xác minh quyết định |
| POST /processing-jobs/{jobId}/retry | reason | PM trong luồng Drone. If-Match theo version đã đọc, WebSession, CSRF và Idempotency-Key. Lý do trim, tối đa 1.000 theo DTO |

| Trường hoặc điều kiện | Guard hiện hành | Trạng thái |
| --- | --- | --- |
| Role, source identity, dataset/work/job/attempt | Kiểm tại route, reader và command trước khi trao quyền ghi | SOURCE_VERIFIED và regression theo session |
| Lý do quyết định | Trim và chặn chuỗi rỗng. Giữ nguyên lý do trong journal theo request | SOURCE_VERIFIED. Inline server field errors, focus và liên kết aria còn cần nghiệm thu |
| Phân loại và severity | Class phải thuộc catalog, severity hợp lệ khi Chấp nhận | SOURCE_VERIFIED |
| Đích LINK_EXISTING | ID và version đã đọc của Defect đích, đối chiếu scope và thông tin nguồn trước ghi | SOURCE_VERIFIED |
| Điều kiện replay và readback | Không thay body hoặc key của command đã giữ. Có receipt thì xác minh bằng GET. Session mới phải qua guard | SOURCE_VERIFIED. FIXTURE_VERIFIED cho lỗi GET sau receipt. Đổi tài khoản trong CSRF/POST còn mở ở browser |
| GPS, lý trình, timestamp | Giữ độ chính xác nguồn. Hiển thị Km cắt hai chữ số. Timestamp chưa xác định không thành marker tại 0 | AUTOMATED_TEST_PASSED cho trình bày Km và marker |

## UI/UX và đối chiếu BEFORE/AFTER

- Icon Material Symbols từng hiện thành chữ trên live canvas khi font chưa tải. Thay bằng Lucide trong component canvas, video, timeline và quyết định. Giữ tên truy cập của các nút biểu tượng.
- Supervisor dùng nhãn quyền chỉ xem dạng văn bản và vẫn nhìn thấy trạng thái nhiệm vụ khi có. Header dùng kiểu chữ heading hiện hành.
- Lý trình trên màn nhiệm vụ đã lên lịch và liên kết chi tiết Defect dùng cùng formatter cắt hai chữ số. Chuỗi rỗng giữ trạng thái thiếu dữ liệu và giá trị 0 được giữ.
- Bỏ prop lỗi lý do luôn trả undefined. Điều kiện yêu cầu lý do trên nút và command được giữ.
- Bổ sung quy tắc nghiệm thu riêng PM/Sup trong AGENTS.md và docs/ai-handover/10_QUALITY_GATE.md.

## Browser, Network, media và bằng chứng

- PM và Supervisor đăng nhập thành công, CSRF/login/session sau đăng nhập đều HTTP 200. Deep link của đợt cũ trả HTTP 404 ở cả dataset và task cho hai phiên. Canvas hiện lỗi tải với nút thử lại. Runner tìm lại bản nộp bằng các GET theo contract từ dự án được cấp quyền và mở canvas có dữ liệu.
- Ảnh so sánh nằm ngoài source tại visualizations của chat. survey-ai-scoped là lần chụp với icon cũ. survey-ai-final là lần chụp desktop sau khi thay icon. survey-ai-mobile gồm lượt kiểm tra theme ở 768×1024 và 390×844. Mỗi thư mục có results.json ghi theme thực tế và status đã ẩn ID trong đường dẫn.
- Network evidence ghi method, path đã ẩn ID và status theo phiên. Chưa đo tải truyền theo byte, lặp request theo full URL, tỷ lệ buffering hoặc thời gian đủ 252 findings cùng điều kiện, nên chưa có kết luận tăng tốc.
- Regression hiện có kiểm tra progressive hydration, phạm vi phiên, seek và source preview. Browser đã tải video thật. Ca seek ngẫu nhiên, bounding box so với frame, GPS và dữ liệu ở các kích thước 0/1/10/50/100/252 còn thiếu bằng chứng runtime.
- Runner chỉ cho tải font ngoài origin. Tile bên ngoài bị chặn nên bằng chứng GIS dùng để kiểm tra pane/canvas, còn chất lượng bản đồ nền và tương tác marker cần ca riêng.
- Figure 14(b) có ảnh ứng viên PM Light ở 1440×900. Cần thêm ảnh thể hiện rõ nguồn vị trí và đối chiếu frame trước khi chốt. Figure 14(a) còn thiếu ảnh trạng thái xử lý từ tracker. Report 3 giữ ngoài phạm vi chỉnh sửa.

## Backend gaps và quality gates

Các mục phối hợp Backend hiện hành được giữ. HTTP 404 đối với ID của lần chạy cũ chưa đủ căn cứ để mở mục BE mới. Ca ghi thật là BLOCKED_UAT theo phạm vi cấp quyền. Fixture xác nhận Báo sai, Chấp nhận, gom khiếm khuyết, xung đột, timeout và đọc lại sau biên nhận theo các ca bên dưới.

- Typecheck và production build PASS, LAB_CHUNKS=0. Vite có cảnh báo kích thước chunk MapLibre.
- Full suite 456/456. Inbox đúng cohort 25/25. Drone/Survey/AI đúng cohort 127/127. Hai regression mới về trạng thái Supervisor và Km PASS.
- Git diff --check PASS. Báo cáo này ghi phần kiểm chứng đã có và các ca còn mở.

## Kết quả bổ sung

| Vai trò | Live tại localhost:5175 | Fixture cô lập tại 127.0.0.1:5189 |
| --- | --- | --- |
| PM | Session/CSRF 200. Xem 156 phát hiện, mở và đóng đối chiếu, đi từ Chi tiết nhiệm vụ qua tracker và nút Mở kết quả thẩm định. | 0/1/252 phát hiện. Lý do chỉ có khoảng trắng bị chặn. Xác minh body trim, CSRF, idempotency, 400, 409, 412, 422 và phục hồi sau receipt khi GET trả 503. |
| Supervisor | Session/CSRF 200. Xem cùng 156 phát hiện. Có nhãn Giám sát chỉ xem, không có Chấp nhận hoặc Báo sai. | Một phát hiện ở chế độ chỉ xem, không có POST. |

- Cả hai vai trò đã xem Light và Dark ở 1920×1080, 1440×900, 1366×768, 1280×720, 768×1024 và 390×844. Dùng bộ desktop và bộ mobile đã chọn theme trước khi đổi viewport. Chrome ghi 0 tên icon kỹ thuật xuất hiện trong canvas sau bản vá.
- Cả hai vai trò chuyển từ mục 1 sang 2, bấm Sau liên tiếp tới mục 5 rồi quay về mục 4. Mốc hiển thị 110,027 / 129,004 / 59,017 giây tương ứng currentTime 110,0275 / 129,0045 / 59,0175 giây. Có overlay sau seek trong các mẫu. Chưa đối chiếu decoded frame và từng bounding box với nguồn PTS độc lập.
- GIS tải canvas. Phát hiện mẫu ghi Chưa có GPS và không có marker ở thời điểm quan sát. Lượt thử tile thật bị cơ chế phê duyệt tự động từ chối vì request gửi chỉ mục tile suy ra từ vị trí khảo sát thực tế tới Google. Tile bên thứ ba bị chặn trong lượt chạy đọc đã lưu. Nghiệm thu tile, marker có GPS và provenance đầy đủ còn BLOCKED_UAT.
- Fixture PM xác nhận hiển thị đủ danh sách ở các bộ 10, 50, 100 và 252. Bộ 252 đọc các offset 0, 100 và 200. Đây là phép thử danh sách. Full Data Ready, dung lượng truyền, GET trùng và đối chứng media trước/sau còn thiếu benchmark.
- Bản sửa xử lý 400 validation_error của quyết định AI như một lần ghi đã bị từ chối và bỏ journal tương ứng để có thể sửa nội dung. Với 412 concurrency_conflict, khóa thao tác, yêu cầu đọc lại và giữ lý do PM theo scope phiên và phát hiện. Fixture xác nhận 412 đọc lại khôi phục lý do, còn GET 503 sau receipt chỉ cần thêm GET, với một POST tổng cộng. 422 là ca tương thích lỗi chung, OpenAPI của POST này công bố 400 validation_error.
- Các ca browser còn mở gồm quyết định tái phát, field error có cấu trúc và focus, đổi phiên tại CSRF/POST, GPS có dữ liệu, auto-pause/buffering, đối chiếu đầy đủ frame và luồng từ các entry point khác. Live mutation vẫn BLOCKED_UAT. Chưa có bằng chứng cần mở mục Backend mới.
- Artifacts ngoài repository gồm survey-ai-scoped (BEFORE), survey-ai-final và survey-ai-mobile (AFTER), survey-ai-interactions/results.json (Network và hành vi), survey-ai-fixture-results.json (8/8). Ảnh pm-tracker.png là ứng viên Figure 14(a), ghi trạng thái Thành công ở Dark. Ảnh pm-review-1440-light.png là ứng viên Figure 14(b), chưa thể hiện provenance GPS. Report 3 nằm ngoài phạm vi hiện tại.

## Kiểm chứng tiếp nối

- 14 ca Playwright fixture khác nhau đã đạt qua ba lượt. Giữ evidence tại survey-ai-fixture-resume-results.json (12 ca), bản ghi ca link tại survey-ai-fixture-link-timeout-results.json và bản chạy lại timeout tại survey-ai-fixture-timeout-results.json.
- KEEP_NEW gửi một POST với mã CRACK đọc từ danh mục, mức LOW do PM chọn và phiên bản tuyến từ facts. GET xác minh cùng decision ID/version.
- LINK_EXISTING gửi một POST với Defect ID/version từ danh sách đề xuất, lý do đã trim và đọc lại đúng quyết định. Tái phát dùng workflow riêng, còn mở.
- Timeout dùng ngưỡng 15 giây của Axios. Sau một POST chưa có receipt, UI hiển thị lệnh đang chờ. Chỉ khi PM bấm Đối soát, trình duyệt gửi lại cùng body và Idempotency-Key rồi xác minh qua GET. Lượt đầu chờ nút xuất hiện khi nút còn disabled. Lượt chạy lại chờ nút thực sự khả dụng.
- Quality gates trong lượt tiếp nối đạt 456/456 toàn repo, Inbox 25/25, Drone/Survey/AI 127/127, TypeScript và production build. GET CSRF tại localhost:5175 tiếp tục trả HTTP 200.
## Chốt vùng xem ảnh và video

- Bỏ banner kỹ thuật về việc chưa xác nhận khung video. Đưa thông báo đang tải, lỗi video và nút Tải lại video xuống dưới khung. Khi thiếu ảnh, vùng trống vẫn giải thích tình trạng. Mã phát hiện, loại lỗi, độ tin cậy, bounding box, timestamp và mục Bằng chứng nguồn vẫn hiển thị theo dữ liệu thực tế.
- Danh sách đặt số đếm tải chi tiết vào mục mở rộng. Thông báo thiếu dữ liệu thẩm định và số phát hiện đọc lỗi vẫn hiển thị. Dòng dưới video giữ thông tin giới hạn của timeline để người dùng hiểu phạm vi thao tác Dừng tại phát hiện.
- LIVE_READ_VERIFIED trên cùng bản nộp 156 phát hiện. Figure 14(b) là `survey-ai-figure14/pm-finding.png` ở 1600×1200 Light, thể hiện nguồn ảnh, timestamp, bounding box, model và điều khiển quyết định PM. Phát hiện mẫu chưa có GPS. Ảnh nội bộ Supervisor là `survey-ai-closeout/sup-finding.png`, thể hiện quyền chỉ xem. Artifacts nằm trong thư mục visualizations của chat ngày 2026-12-03, ngoài Git.
- FIXTURE_VERIFIED trong `targeted-closeout-fixture.json` cho PM nhận lỗi server có cấu trúc ở trường lý do. Trình duyệt xác nhận thông báo tiếng Việt, focus, aria-invalid, aria-describedby, xóa lỗi khi sửa và dọn journal của lệnh bị từ chối. Supervisor chỉ xem với 0 POST. Cần thêm bằng chứng trình duyệt cho severity, phân loại, đích đối chiếu, gửi lại sau khi sửa và lệnh tái phát.
- Còn mở kiểm chứng đổi phiên giữa GET/CSRF/POST, đối chiếu frame đã decode và bounding box với nguồn độc lập, marker có GPS, auto-pause/buffering và benchmark cùng điều kiện với 1801a78c. Live mutation và bản đồ nền qua tile bên thứ ba vẫn BLOCKED_UAT. Không có số liệu mới để kết luận Full Data Ready hoặc tốc độ media.
- TypeScript và production build đạt. Toàn repo 457/457, Inbox 25/25, Drone/Survey/AI 127/127. Regression mới kiểm tra nội dung kỹ thuật bị bỏ, vị trí trạng thái dưới khung và sự hiện diện của logic đánh dấu bounding box. Vite vẫn cảnh báo chunk MapLibre lớn.
- Figure 14(a) được chụp lại ở PM Light tại survey-ai-figure14-confirmed/pm-tracker.png. Ảnh cho thấy job Thành công, lần chạy 1 và Đã có kết quả. Một số icon Material Symbols trên tracker vẫn hiện tên chữ khi font không tải. Đây là bằng chứng nội bộ, cần xử lý tài nguyên font trước khi dùng làm hình công bố.

## Nghiệm thu bố cục Thẩm định AI cho PM và Supervisor

CSS desktop giới hạn chiều cao panel quyết định theo viewport, tạo vùng cuộn riêng và chặn lan truyền cuộn. Grid căn mỗi cột theo mép trên nên mép dưới lệch nhau. Grid giờ kéo dài ba panel cùng hàng theo nội dung. Trên tablet và mobile, thứ tự đọc là danh sách phát hiện, vùng bằng chứng, panel thẩm định. Danh sách phát hiện giữ giới hạn cuộn riêng. Khung media giữ tỷ lệ 16:10, video dùng object-fit contain.

| Vai trò, 1440×900 Light, Thông số AI mở | Trước, vùng hiển thị / nội dung | Sau, vùng hiển thị / nội dung | Hành vi |
| --- | --- | --- | --- |
| PM | 708 / 927 px | 901 / 901 px | Cuộn trang chính tới liên kết chi tiết và ảnh đa kỳ. Trường lý do nhận 580 ký tự trong phép thử đọc, sau đó xóa nội dung thử. |
| Supervisor | 708 / 929 px | 879 / 879 px | Cuộn trang chính tới thông số cuối. Có thông báo chưa có quyết định của PM trong finding mẫu và không có nút Chấp nhận hoặc Báo sai. |

- LIVE_READ_VERIFIED với dữ liệu thật 156 phát hiện tại localhost:5175. CSRF, đăng nhập và session sau đăng nhập trả HTTP 200 cho cả hai vai trò. Mỗi vai trò đạt 12/12 tổ hợp viewport và theme ở 1920×1080, 1440×900, 1366×768, 1280×720, 768×1024 và 390×844. Khi đóng/mở Thông số AI, kiểm tra rect, scrollHeight, clientHeight và phần tử cuối tại điểm cuộn. Desktop trùng mép trên/dưới. Tablet và mobile xếp dọc, không tràn ngang.
- Canvas giữ mã phát hiện, nguồn bằng chứng và bounding box. Vị trí các mẫu sau khi bấm Trước/Sau được ghi theo currentTime và có overlay trên cả hai vai trò. GPS của finding minh họa chưa có dữ liệu. GIS hiển thị canvas, chưa nghiệm thu marker có GPS và bản đồ nền. Bản đồ tile thật từ tọa độ khảo sát vẫn bị cơ chế phê duyệt tự động từ chối.
- PM thấy phân loại dự kiến và nhãn chưa lưu. Tên loại AI nhận diện nằm trong Thông số AI. Phân loại đã lưu chỉ hiển thị khi có quyết định KEEP_NEW đã xác minh và đọc được loại khiếm khuyết từ Backend. Trạng thái đọc lỗi hoặc bị giới hạn quyền có thông báo riêng. Breadcrumb dùng Đợt bay Drone hoặc Giám sát Drone theo role và giữ scope điều hướng.
- Thay icon tracker và các panel liên quan bằng Lucide. Lượt kiểm tra riêng ở Light khi chặn CDN font hiển thị Thành công, lần chạy 1, Đã có kết quả và ghi 0 icon dạng chữ bên trong tracker. Lượt kiểm tra toàn canvas từng timeout khi chờ CTA tracker. Lượt kiểm tra riêng mở được chi tiết kết quả mà không tăng timeout.
- FIXTURE_VERIFIED cho 4 ca gồm lỗi trường lý do 400 và focus, ghi KEEP_NEW theo contract, lấy lại quyết định sau GET 503 với một POST, và Supervisor chỉ xem với 0 POST. Giữ các ca còn mở về quyết định tái phát, đổi phiên khi request đang chạy, một số validation, decoded frame, GPS, buffering và benchmark. Ca ghi thật vẫn BLOCKED_UAT. Giữ nguyên 11 mục phối hợp Backend. Report 3 chưa được chỉnh sửa.
- Quality gates đạt TypeScript, production build, git diff --check, 460/460 toàn repo, Inbox 25/25, Drone/Survey/AI 127/127 và 6/6 test tập trung. LAB_CHUNKS=0. Build còn cảnh báo kích thước chunk MapLibre.

Ảnh và JSON nằm ngoài Git trong thư mục visualizations của chat ngày 2026-12-03.

| Bằng chứng | Tệp |
| --- | --- |
| BEFORE, PM và Supervisor 1440×900 Light | survey-ai-layout-before/pm-1440-light-top.png và sup-1440-light-top.png |
| AFTER, PM và Supervisor 1440×900 Light | survey-ai-layout-final/pm-1440-light-top.png và sup-1440-light-top.png |
| Figure 14(a), tracker PM Light | survey-ai-layout-tracker/pm-tracker.png |
| Figure 14(b), canvas PM Light và bounding box | survey-ai-layout-final/pm-finding.png |
| Canvas Supervisor, quyền chỉ xem | survey-ai-layout-final/sup-finding.png |
| Live rect, overflow, signin và hành vi, gồm lượt cho phép tải font và lượt chặn font | survey-ai-layout-after/results.json và survey-ai-layout-final/results.json |
| Fallback icon tracker khi CDN font bị chặn | survey-ai-layout-tracker/results.json và tracker-crop.png |
| Fixture cho quyết định, lỗi và readback | survey-ai-layout-fixture.json |


## Bố cục ba cột và vùng cuộn danh sách

Giới hạn chiều cao theo viewport của danh sách khiến card bị cắt sớm dù panel còn chỗ. Trên desktop, danh sách dùng phần chiều cao còn lại của panel và cuộn riêng. Khi đổi phát hiện, danh sách đưa card đang chọn vào vùng nhìn mà không cuộn trang. Tablet và mobile xếp dọc, với danh sách cuộn riêng tối đa 14 rem. Khung media dùng phần chiều cao còn dư trên desktop, giữ `object-fit: contain` cho video nguồn 1920×1080. Bằng chứng nguồn vẫn đóng/mở theo thao tác người dùng. Panel quyết định theo chiều cao nội dung và dùng cuộn trang chính.

| Kiểm tra | PM | Supervisor |
| --- | --- | --- |
| Chrome đọc thật, cùng bản nộp 156 phát hiện | 12/12 viewport và theme, cuộn được tới card cuối và tự cuộn khi bấm Trước/Sau | 12/12 viewport và theme, cuộn được tới card cuối và tự cuộn khi bấm Trước/Sau |
| 1440×900 Light, Thông số AI đóng | Hàng desktop khoảng 863 → 670 px | Hàng desktop khoảng 863 → 668 px |
| Thông số AI mở | Ba panel cùng mép trên/dưới, phần tử cuối truy cập được qua cuộn trang | Ba panel cùng mép trên/dưới, phần tử cuối truy cập được qua cuộn trang |
| Quyền trên giao diện | Có Chấp nhận và Báo sai | Chỉ đọc, 0 nút Chấp nhận/Báo sai |

- LIVE_READ_VERIFIED tại localhost:5175. Sáu viewport là 1920×1080, 1440×900, 1366×768, 1280×720, 768×1024 và 390×844 ở Light và Dark. Đã thử bộ lọc Hợp lệ rỗng và trở về danh sách đầy đủ, đổi kích thước desktop/mobile, đóng/mở Bằng chứng nguồn. Trang không tràn ngang trong 24 tổ hợp role, viewport và theme. Browser luôn chặn lệnh ghi nghiệp vụ trong lượt đọc thật.
- FIXTURE_VERIFIED với một phát hiện và lỗi máy chủ HTTP 400 ở trường lý do. Panel PM tăng từ 719 lên 727 px ở 1440×900, bằng chiều cao nội dung, textarea và nút quyết định còn trong panel. Lỗi nhận focus và hết khi sửa lý do. Supervisor chỉ đọc, 0 POST.
- TypeScript, production build, git diff --check, 6/6 test tập trung và 465/465 regression đạt. Build còn cảnh báo chunk MapLibre.
- Artifacts ngoài Git gồm `survey-ai-panel-before/results.json` và `survey-ai-panel-after/results.json` cùng ảnh trước/sau theo từng role, viewport và theme. `survey-ai-panel-after/pm-finding.png` là ảnh PM Light 3360×2880 cho Figure 14(b), UI-08, gồm ba cột, video, bounding box, Bằng chứng nguồn và controls PM. Phát hiện minh họa chưa có GPS. Validation fixture nằm tại `survey-ai-panel-validation.json`. Lượt canvas PM có timeout riêng khi chờ CTA trên tracker sau khi hoàn tất các kiểm tra layout. Các giới hạn live mutation, GPS và đối chứng frame ở phần trên vẫn còn.
- Sau khi API yên ít nhất 3 giây, lượt tách riêng đối chứng, mở Bằng chứng nguồn, đổi viewport và đóng Bằng chứng nguồn ghi 0 request API cho mỗi vai trò. Lượt gộp trước đó còn ghi GET media ở PM, trong khi lượt đo sớm còn trùng với quá trình tải facts của Supervisor. Log tách pha nằm ở `survey-ai-panel-network/results.json`.
