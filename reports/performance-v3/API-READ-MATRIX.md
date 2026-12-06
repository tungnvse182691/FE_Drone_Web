# API Read Matrix

`dbf15ab` giữ khóa query và các API hiện hành. Hàng đợi PM Dashboard ưu tiên `/pm/proposals` sau khi foreground nhả ngân sách. Cặp A/B có 55 GET trước T2 trên cả hai bản, 61 → 58 GET tại mốc mount đích. [Benchmark](BENCHMARK.md)

Dashboard PM `9fd9b22`: GET `/projects/{projectId}/repair-packages` đọc toàn bộ catalog theo actor/phạm vi. GET `/projects/{projectId}/repair-packages/{packageId}/items` dùng khóa chung actor/project/package/version với màn Gói sửa chữa. Dashboard bắt đầu với ba gói và chỉ đọc các gói còn lại khi mở rộng; KPI đếm catalog đầy đủ. Hai cặp runtime GET items 8 → 3, tổng GET trước T2 60 → 55. `invalidateRepairWorkflow` khớp cả query cha và items theo project khi thay đổi nghiệp vụ. Invalidation/lỗi items runtime còn mở. [Benchmark](BENCHMARK.md)

P01 REAL PM dùng `GET /projects/{projectId}/ai-candidates/{detectionId}` vừa xác minh theo cùng project, job, attempt, dataset version và nguồn video. Với schema `anh02.ai-candidate.v1`, chỉ cặp `disposition: null` và `dispositionVersion: null` tường minh xác nhận không có quyết định tại thời điểm đọc. `RealAiCandidateRepository.cs` và `CandidateDecisionRepository.SourceReads.cs` đọc cùng `HuyCandidateSourceHead` và `SourceDecisions`. Tám cặp response trực tiếp đều HTTP 200. Hai cặp null khớp `UNDECIDED`, sáu cặp có head khớp ID và version của `DECIDED`. Field thiếu, dữ liệu không nhất quán hoặc có head vẫn đọc current decision riêng. GET Sup và đọc lại quyết định sau ghi vẫn theo reader tương ứng.

Tim tuyến (`cfa93db`) dùng chung `/projects` với query theo phiên. Retry yêu cầu đọc mới và `/work-package` vẫn kiểm đúng project trước khi chọn tuyến. GET hình học theo cặp roadSection/routeVersion và các đọc xác minh trước/sau lệnh vẫn đi qua reader hiện hành. Khảo sát dùng GET record theo ID rồi GET `/work-package`, GET `/geometry-package` theo các pin đã lưu và GET `/members` cho TASK.

Chi tiết dự án (`a4272b0`) dùng chung query `/projects` theo epoch, actor và role với service tổng hợp. Khi ID khớp danh mục hiện tại, `/projects/{projectId}/members` và `/projects/{projectId}/lifecycle` có thể chạy cùng phần tổng hợp. Query thành viên giữ khóa includeHistory. Query lifecycle giữ validation ETag và TTL hiện có.

Dashboard Sup (`cb86a93`) lấy ID từ GET `/projects`, sau đó khởi động GET `/projects/overviews` cùng nhóm `/projects/{projectId}/reports/{summary,timeline}`. Overview đọc theo lô tối đa 100 ID. Báo cáo giữ pool ba dự án. Dashboard PM lấy số chờ thẩm định qua các run `SUCCEEDED` và kết quả từng run. Chưa xác minh được projection tương đương cho KPI này.

`675e7d4` dùng query chung cho GET summary ở Dashboard Sup, ReportingMenu, warm-up của ReportingMenu và ReportingMetricsPanel. Key chứa epoch, project, actor, role và filters, freshness 30 giây trong RAM. Dashboard và RiskAnalytics đọc với freshness 0 sau thao tác tải lại. Báo cáo KPI gọi refetch trực tiếp. Response dùng cùng validator dự án, filter và projection. Đổi project, người dùng, vai trò hoặc filter tách key.

`efe6ffd` dùng chung GET `/api/v1/projects/{projectId}/defects/{defectId}` khi các candidate cùng AbortSignal của phiên review, auth epoch, project và defect ID. Chỉ dùng chung lúc in-flight. Reader vẫn xác minh project, ID và ETag. GET current decision PM, đọc lại sau ghi và các lần GET Defect về sau vẫn theo kiểm tra hiện có.

P02 có ba consumer của GET `/api/v1/projects/{projectId}/reports/summary` theo contract PM/Sup. Dashboard Sup đọc filter rỗng cho từng project. ReportingMenu dùng query `report-menu` theo epoch/project/filter và có refetch. ReportingMetricsPanel dùng state cục bộ theo epoch/actor/role/project/filter và revision để đọc lại. Có thể tái sử dụng khi bộ lọc và phạm vi phiên trùng nhau. Chưa có trace cặp điều hướng.

| Phase | Reader | Method và path | Phạm vi và dependency | Kiểm tra / reuse |
| --- | --- | --- | --- | --- |
| P00/P03 | WebSession | GET /api/v1/auth/web/session | Cookie WebSession trước khi render các reader được bảo vệ | Giữ renew và scope theo auth epoch |
| P00/P03 | Danh mục dự án | GET /api/v1/projects | Vai trò đã xác thực | Query dùng chung, cần xác minh runtime theo PM/Sup |
| P00/P08 | Thông báo | GET /api/v1/notifications | Vai trò đã xác thực và filter theo consumer | Trace P00 thấy 4 GET, chưa phân loại trùng vì cần đối chiếu param và thời điểm |
| P01 | Dataset | GET /api/v1/datasets/{datasetId} | Đọc song song với task, xác minh quan hệ task và project trước khi nhận scope | React Query `ai-review-mission` theo epoch, actor, role, task, dataset. Freshness mặc định 30 giây và retention 10 phút. Dùng chung với nút mở kết quả. |
| P01 | Survey task | GET /api/v1/survey-tasks/{taskId} | Task ID từ route và phải thuộc cùng dự án với dataset | Chung query và vòng đời với dataset. Auth epoch mới tách key. Logout dọn QueryClient. |
| P01 | Work | GET /api/v1/projects/{projectId}/ai-videos | Filter datasetId, offset và limit | Bind job, attempt, source video |
| P01 | Detection | GET /api/v1/projects/{projectId}/ai-jobs/{jobId}/detections | Work đã xác minh, offset và limit | Kiểm offset, limit, jobId, attemptId và hasMore |
| P01 | Candidate facts | GET /api/v1/projects/{projectId}/ai-candidates/{detectionId} | Detection ID theo job/work/attempt | Scope REAL, dataset version, video, timestamp và bounding box |
| P01 | Candidate decision | GET /api/v1/projects/{projectId}/candidate-decisions | Current decision PM, link sang Defect nếu có | Giữ đọc hiện hành, không suy từ confidence |
| P01 | Decision theo ID | GET /api/v1/projects/{projectId}/candidate-decisions/{decisionId} | Theo disposition và quyền | Giữ ranh giới Sup |
| P01 | Video metadata | GET /api/v1/files/{fileId} | Source file ID từ work | VERIFIED, MIME, version và size |
| P01 | Telemetry | GET /api/v1/projects/{projectId}/ai-videos/{workId}/telemetry | PM và source đã xác minh | Kiểm GPS theo đúng video và attempt |

Critical path AI hiện tại đi từ WebSession qua dataset và work, rồi tách sang danh sách, candidate đã chọn và metadata video. Current decision phụ thuộc facts. Telemetry hiện chờ dữ liệu nguồn video. Dashboard, sửa chữa, project chi tiết và các endpoint còn lại cần bổ sung consumer, filter, cache key, freshness, invalidation, latency và byte khi thực hiện phase tương ứng.

### Query AI dùng chung tại `f43ebc8`

| Query | Key và freshness | Consumer và giới hạn |
| --- | --- | --- |
| `ai-review-work` | auth epoch, actor, role, project, dataset, dataset version, work, job. `staleTime: 0` | AiRunTracker hover/focus và review. Chia sẻ in-flight và xác minh lại current attempt sau khi GET kết thúc. |
| `ai-review-page` | Scope work cộng attempt, source file ID và offset. Fresh 30 giây, giữ RAM theo QueryClient | AiRunTracker chuẩn bị trang đầu. Review dùng lại trang đã xác minh và đọc tiếp đến terminal. |
| Facts và state ứng viên | Session review giữ từng row. Facts xác minh work, job, attempt, dataset version và source. | PM detail đọc current decision. Sup đọc theo disposition và giữ restricted khi 403. Dữ liệu trang chưa có đủ frame/bbox/version để thay facts. |

Auth epoch mới tách key và logout dọn QueryClient. Work trả attempt hoặc source khác dẫn đến key trang mới. GET page dùng lại khi Back giảm từ 2 xuống 0 trong lượt đo 156 hàng. Source version, decision mutable và linked defect vẫn có reader riêng.
P02 dùng chung `project-members` theo epoch, tài khoản, role, project và `includeHistory` hiệu lực. Fast Track PM gửi cùng bộ lọc với chi tiết dự án PM. Sup có thể yêu cầu lịch sử riêng. P05 giữ GET task và ETag trước khi mở hai nhánh GET độc lập gồm `/members` và `/work-package` → `/geometry-package`. Các pin lịch sử và phân trang giữ nguyên.

| Task | Chuỗi đọc | Phạm vi và xác minh |
| --- | --- | --- |
| P06-A | `GET /cases/{caseId}` → `GET /projects/{projectId}/defects/{id}` | Phân loại dùng `defectIds` từ snapshot chi tiết đã xác minh trong phiên. Đọc lại Case nếu snapshot thiếu dấu xác minh hoặc khác phiên. Lỗi từng Defect giữ riêng. |
| P07-A | `GET /projects/{projectId}/field-inspection-tasks/{taskId}` → `/history` và `/submissions/{submissionId}` song song | Project/task/version/ETag xác minh trước, bản nộp pin bằng `latestSubmissionId`. Mỗi lệnh review vẫn đọc mới trước lệnh và sau receipt. |
| P07-B | `GET /projects/{projectId}/defects/{defectId}` và danh sách `/field-inspection-tasks` song song | Tuyến tiếp tục đợi kiểm ID/project của Defect. FIELD giữ scope, cursor và quan hệ Defect. Đóng modal hoặc đổi hồ sơ sẽ hủy các reader. |

| Thay đổi | Reader và phạm vi | Hành vi khi đọc lại |
| --- | --- | --- |
| P01 tracker | Dataset phải khớp project/task trước khi đọc work theo trang. Tối đa 3 GET /processing-jobs/{jobId} cùng lúc trên một trang. | Mỗi job xác minh ID và status. Giữ nguyên thứ tự Backend. |
| P02/P04/P08 | Danh sách dự án và RiskAnalytics dùng `project-list` theo epoch/actor/role, gồm length_km và stationing_text. | Freshness 60 s sẵn có. List refetch và invalidation cập nhật sau lệnh như trước. |
| P07 crew | Đề xuất và nghiệm thu dùng `project-members` theo project, actor, epoch, role và lịch sử hiệu lực. | Invalidate đọc lại tên. Item và history tiếp tục qua reader riêng. |
| P08 | Badge và inbox dùng đầu trang thông báo. Tab tiếp nhận đọc catalog dự án theo actor và sau đó receiving-requests, clocks. | Kiểm filter, cursor và role mỗi lần truy vấn. |
| P09 | Hover dự án, tra route hiện tại khi queue cấp request. | Giữ lượt đã gửi khi bắt đầu phát/tua. Bỏ lượt hover đang đợi nếu chuyển sang dự án khác. |
| P10 | GET /uploads/{id} dùng no-store, đối chiếu session/file/version/ETag. GET ảnh từ contentPath của evidence hạng mục được chọn. | VERIFIED trả readback hiện có. VERIFYING tiếp tục poll. Đổi nghĩa vụ/đóng màn thì hủy đọc ảnh và thu hồi URL. |

Dashboard PM và Gói sửa chữa dùng chung query đọc package/item theo actor và phạm vi dự án. Query planning gồm ID/version gói của từng dòng. Dashboard thu gọn đọc planning của 3 thẻ hiển thị, mở rộng đọc các thẻ còn lại theo danh sách. Lỗi planning giữ số hạng mục đã xác minh. Khi mở lại Ngoại tuyến, GET devices dùng lại dữ liệu của đúng dự án. F5 đọc mới. [Benchmark](BENCHMARK.md)

| Route | Nguồn đọc đã đối chiếu trong preview PM | Phạm vi và dữ liệu |
| --- | --- | --- |
| R19 | `GET /survey-tasks/{taskId}` và `GET /datasets/{datasetId}` trước ba trang detection. Sau đó `GET /projects/{projectId}/ai-candidates/{detectionId}` và `GET /projects/{projectId}/candidate-decisions?sourceKind=…&sourceId=…`. | Task và dataset xác định scope job/attempt. Chọn lại bốn mục đã đọc không gọi lại facts/current decision. Hai mục lỗi được đọc riêng khi retry. |
| R14 | `GET /projects/{projectId}/survey-plans` và `GET /projects/{projectId}/survey-tasks` với `limit=100`. | Cần cả hai nguồn cho mỗi project trong bộ lọc hiện tại. Lượt có bốn GET lỗi chưa xác minh được tổng. |
| R47 | `GET /projects/{projectId}/reports/timeline` với `aggregateType=Project`, `aggregateId=projectId`, khoảng 30 ngày và `pageSize=100`. | Query theo phiên, project và kỳ lọc. Sau F5, Backend trả 28 sự kiện duy nhất và hết cursor, coverage `PARTIAL`. Mở chi tiết dùng dòng đã đọc. |

[Benchmark](BENCHMARK.md)

P01/P10 `ea95e39` giữ GET Range video, ảnh gốc và scope của từng candidate. Khóa timestamp trình bày không thay API hoặc contract. P03 `76c46fd` đọc `repairItemsByStatus` từ summary hiện có, yêu cầu metric đầy đủ/AVAILABLE trên toàn phạm vi và kiểm status trùng. Không phát sinh GET.

## Kiểm tra contract facts và Sup (06/12/2026)

- `GET /projects/{projectId}/ai-candidates/{detectionId}` có facts theo từng ID (attempt/job/dataset/source/frame/version) và disposition/dispositionVersion mutable. Không tìm thấy reader facts theo batch trong contract đã kiểm. `getReviewCandidate` vẫn kiểm scope, bbox/timestamp và đọc decision đúng quyền.
- `aiReviewMissionQuery` chia sẻ mission/work/page giữa các màn; work staleTime 0 xác minh attempt hiện hành, page 30 s theo attempt/source. Chưa có chứng cứ cho phép reuse toàn facts response có disposition cũ mà vẫn giữ đầy đủ trạng thái hiện hành.
- `/projects/overviews` và `/projects/{projectId}/reports/summary`: runtime Sup đủ 8 dự án nhưng metric length/repair chưa đầy đủ. Runner mới lưu availability và giá trị theo fingerprint project khi đọc thành công.

P04 `GET /projects/{projectId}/crs-profiles`: độ phụ thuộc đọc CRS theo project/epoch/reload, độc lập với `GET .../geometry-drafts/{draftId}` và readiness. Contract API-065 giữ nguyên, đọc draft/ETag/readiness và kiểm trước mutation vẫn riêng.

P05: detail giữ GET PLAN/TASK và ETag trước `describeScopes`. Sau đó `/work-package`, `/members` (chỉ TASK) và `/geometry-package` theo cặp routeVersionId/segmentSetId độc lập. Gói hình học dùng chung trong lượt đọc theo đúng cặp pin, vẫn xác minh `PUBLISHED`/`SUPERSEDED`, metadata và từng segment.


| P06-B | `GET /projects/{projectId}/reports/{reportId}/matching-location` | Đọc nhiều phản ánh độc lập với tối đa hai GET chạy đồng thời. Giữ kiểm tra reportId, sourceVersion, geometryVersion, evidence và lỗi từng nguồn. Quy trình lệnh tiếp tục đọc mới như trước. |

| P07-B | `GET /projects/{projectId}/repair-packages/{packageId}/items`, `GET .../items/{itemId}/history` | Dùng lại query items của danh sách theo actor/project/package/version. Mở lượt thi công đọc history theo item ID. Gói thiếu version vẫn đọc items trực tiếp. Prefix invalidation lượt thi công giữ theo epoch/project. |

P08-E RPT-09 chuyển từ chuỗi GET `/projects` riêng sang API-049 qua `readProjectCatalog` cùng actor/epoch/role, phân trang đến hết cursor. `POST /projects/{id}/validation-runs` và `GET /validation-runs/{id}` tiếp tục dùng contract hiện có.

P10 tại hồ sơ nhận chuyển. GET lifecycle hủy khi đổi dự án, đổi phiên hoặc rời màn. Sau khi xác minh trách nhiệm hiện hành, bốn GET item, planning, source-defect và history dùng chung signal theo lựa chọn. Nội dung ảnh dùng signal riêng và chỉ gọi khi người dùng mở ảnh. Endpoint và scope theo project chịu trách nhiệm hiện hành giữ như contract hiện có.

P02/P09 giữ cùng key `project-catalog` theo epoch, actor, role và hợp đồng `/projects`. Foreground dùng chung query đang chạy, kể cả khi GET nền chưa được cấp. Thao tác retry vẫn yêu cầu dữ liệu mới theo reader hiện tại.

P08/P09 `/profile`. Trang và modal tài khoản dùng key hồ sơ hiện có theo epoch, actor và role. Khi modal mở, reader foreground ưu tiên query đang chờ và giữ dùng chung GET. Reader điện thoại `/me/phone-number`, hồ sơ chỉnh sửa và các bước xác minh phiên tiếp tục độc lập.

P04/P10 truyền tín hiệu hủy của effect Tim tuyến vào `GET /projects/{projectId}/crs-profiles` và `GET /projects/{projectId}/work-package`. Lượt kiểm điều kiện lập nháp tiếp tục đọc mới riêng trước khi mở form.

P05/P09: `GET /projects/{projectId}/survey-plans` và `GET /projects/{projectId}/survey-tasks` dùng chung query theo phiên, tài khoản, vai trò, dự án và loại bản ghi. Khi đang chờ scheduler, lượt đọc của màn đang mở nâng mức ưu tiên trên query đang chạy và dùng chung promise. Giữ phân trang và invalidation sau ghi.

P07-B panel lượt thi công đọc `GET /projects/{projectId}/repair-packages/{packageId}/items/{itemId}/history` với tối đa hai yêu cầu đồng thời, cùng signal và thứ tự từ danh sách item đã xác minh. P06 hai vai trò mỗi phiên gọi một GET nội dung ảnh của report theo Case. Popup ảnh gốc dùng cùng Blob URL. [Benchmark](BENCHMARK.md)

P08-D. Báo cáo và Phân tích rủi ro dùng chung reader `projectReportingService.geometry` theo phiên, dự án, tài khoản và vai trò. Reader kiểm work-package, phiên bản tuyến, geometry và bộ phân đoạn `PUBLISHED`. Nút Đọc lại yêu cầu revalidation. Phạm vi `ALL` không gọi reader.

## P02/P05 — Hạn hoàn thành trong form khảo sát

`GET /api/v1/projects/{projectId}/work-package` cung cấp `warranties`, `scope`, `roadSectionId`, ngày bàn giao và hai mốc thời hạn. Deadline cấp dự án dùng đúng một hồ sơ scope `PROJECT`, `roadSectionId=null` và ngày hợp lệ. Luồng đọc tuyến gắn `AbortSignal` và đưa hạn cấp dự án vào cùng dữ liệu trả cho form, giảm một GET work-package. Route version, bộ phân đoạn đã công bố, membership và nguồn chọn hồ sơ định kỳ vẫn xác minh theo contract hiện hành.

## P07 — Phân trang hồ sơ nhận chuyển

`GET /projects/{projectId}/repair-packages` và `GET /projects/{projectId}/repair-packages/{packageId}/items` xác minh hàng khác project trên trang đã nhận bằng một lần đọc `GET /projects/{projectId}/lifecycle` cho mỗi lượt đọc collection. Gói đối chiếu ID và project gốc. Hạng mục đối chiếu nghĩa vụ và trách nhiệm hiện tại. Reader kiểm phiên sau lifecycle rồi tiếp tục đúng cursor.

P07/T26 truyền signal theo lượt đọc chi tiết nghiệm thu qua danh mục dự án, danh sách gói/hạng mục, kế hoạch gói, lịch sử, tuyến, nhiệm vụ và bản nộp. GET thành viên tiếp tục do query dùng chung quản lý. Đọc mới trước lệnh, điều kiện ghi và readback giữ contract hiện tại.

P07/T25 · Danh sách điều phối Fast Track dùng lại `GET /projects/{projectId}/repair-packages/{packageId}/items/{itemId}` trong cùng lượt đọc hạng mục nhận chuyển. Crew lấy từ `GET /projects/{originProjectId}/field-inspection-tasks` và phải khớp taskId, defectId, assignmentId. Đọc mới ở lượt danh sách sau và trước lệnh giao việc vẫn theo luồng hiện tại.

P08-A · `GET /projects/{projectId}/members?includeHistory=true` trả các trang gồm phân công hiện hành và đã kết thúc. Reader hồ sơ tài khoản Sup xác minh ngày asOf, cursor, trạng thái và quan hệ theo userId trước khi giữ bản ghi cho lần mở lịch sử đầu tiên của cùng modal. Trang đọc lỗi hoặc thao tác xem lại tiếp tục dùng lượt đọc theo phạm vi hiện hành.

P02/P07 · Invalidation gói sửa chữa tiếp tục hủy GET cũ theo actor và phạm vi dự án. Refetch của các query đang được quan sát dùng chung GET mới của danh mục nếu query cha vừa bắt đầu lượt đọc đó. Regression giữ cache của phiên và dự án ngoài phạm vi. [Regression](../../tests/webQueryCache.test.mjs)

P07-D/T26. `GET /projects/{projectId}/repair-packages/{packageId}/items` phục vụ tổng hợp gói và dựng chi tiết trong cùng lượt đọc. Dùng reader sửa chữa đã có để theo `nextCursor` và xác minh phạm vi nhận chuyển. Mở chi tiết hoặc đọc lại sau lệnh dùng lượt đọc mới. Preflight ghi tiếp tục đọc trạng thái, ETag và bản nộp hiện hành trực tiếp.

P07/T26. `GET /projects/{projectId}/repair-packages/{packageId}/items/{itemId}/history` và `GET …/source-tasks/{taskId}/submissions/{submissionId}` dùng lại kết quả đã xác minh trong cùng lượt mở chi tiết, theo phiên, vai trò, dự án, gói, hạng mục, nhiệm vụ và bản nộp. Lịch sử nhiệm vụ và bản nộp cũ tiếp tục đọc từ source-tasks. Đọc lại thủ công và preflight ghi tiếp tục đọc mới. P08/T28. Tám GET `members?includeHistory=true` khi mở chi tiết Sup cung cấp dữ liệu cho lịch sử phân công trong cùng modal, xác minh runtime với 15 tài khoản. [Benchmark](BENCHMARK.md)

T25. Response `GET …/source-tasks/{taskId}/submissions/{submissionId}` cung cấp hai số đo và ba ảnh kèm purpose. Modal đọc `GET …/source-tasks/{taskId}/evidence/{fileId}/content` theo nhóm mở và ảnh đang chọn. T27. `GET /api/v1/projects/{projectId}/offline/devices` trả HTTP 200 đúng scope sau browser reconnect. [Benchmark](BENCHMARK.md)

P08/T29. `GET /api/v1/projects/{projectId}/retention/files/{fileId}` cung cấp cùng một `RetentionFileView` cho chi tiết và form căn cứ, gồm nghĩa vụ áp dụng và cặp version/ETag đã xác minh. Đóng modal, đổi dự án hoặc đọc lại đánh giá hủy GET còn chạy. Form đang mở giữ snapshot đã dùng lúc mở. `PUT …/basis` giữ kiểm tra version và precondition hiện hành. [Acceptance](ACCEPTANCE.md)

P06/T24 và P08/T29. PM/Sup xác nhận nội dung ảnh theo đúng cặp reportId/evidenceId với hai GET `GET /api/v1/cases/{caseId}/reports/{reportId}/evidence/{evidenceId}/content` mỗi vai trò. Luồng lưu trữ nhận HTTP 200 cho cả chín work-package của danh mục và một GET chi tiết tệp trên mỗi lượt mở đã đo. [Benchmark](BENCHMARK.md)

P08/P10 · Reader tải export trong `bb827e2` truyền một AbortSignal qua `GET /api/v1/projects/{projectId}/exports/{exportId}`, `GET …/manifest` và `GET …/content`. Hủy ở bước manifest dừng trước GET content. Đối chiếu quyền dự án, snapshot, hạn tải, định dạng và ETag gắn với SHA-256 vẫn áp dụng. Hai consumer là hồ sơ xuất và xuất nhãn huấn luyện. Các caller xuất khác chưa truyền tín hiệu. [OpenAPI](../../docs/contracts/openapi.json#L13416) · [Regression](../../tests/projectExportContent.test.mjs)

P08/P10 trên `953eca8`. Consumer Phân tích rủi ro dùng cùng reader detail → manifest → content. Tín hiệu hủy có phạm vi phiên và dự án, được dùng lại giữa các lượt tải cùng phạm vi. GET danh mục export của PM Kênh Đông trả HTTP 200 với `items=[]` và hết trang. Scope, snapshot, checksum và ETag tiếp tục do reader hiện có xác minh. [Regression](../../tests/projectExportContent.test.mjs) · [Trace](../../artifacts/v3-reports-export-runtime.jsonl)

P04 trên `8cf8e10`. GET `/api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions/{routeVersionId}/geometry` dùng tín hiệu của chính lượt đọc Tim tuyến. Cleanup hủy khi đổi dự án, phiên, hoặc reference tuyến/phiên bản, và khi rời màn. Vẫn đối chiếu projectId, roadSectionId, routeVersionId, sourceDraftId nếu đã chọn và tính hiện hành nếu trùng work-package. [OpenAPI](../../docs/contracts/openapi.json#L24189) · [Regression](../../tests/geometryReadModel.test.mjs)
