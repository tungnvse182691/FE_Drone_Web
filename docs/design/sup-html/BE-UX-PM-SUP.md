# RoadGuard Web PM và Giám sát · Bàn giao BE lần đầu

## Trạng thái PM29 · 17/12/2026

Bản tin QA 22:16 UTC+7, BE `54bf8afa` (`G:/My Drive/ChatGPTRP/News/Web/20261217-2216-RoadGuard-Web-PM29-54bf8afa.md`) và `README.md` trong ZIP cùng tên hướng dẫn dùng `openapi.pm29.json` cho 33 đường dẫn thay đổi trên nền PM13 `bebb11ce`. Ba tài liệu trong ZIP chỉ rõ cách tích hợp theo từng phiếu.

**Kiểm tra trực tiếp API QA với origin Vercel, khoảng 22:26 UTC+7 (`CURRENT_VERIFIED`)**

- **L01 đã xử lý trên QA.** Danh mục có 6/6 dự án được phép cho PM và 11/11 cho SUP. Summary toàn phạm vi và từng dự án đều trả HTTP 200. Các chỉ số theo vai trò cộng từ từng dự án khớp với summary toàn phạm vi của vai trò đó. PM truyền UUID ngẫu nhiên ngoài phạm vi nhận HTTP 403 như dự kiến.
- **M01–M02.** Với cả PM và SUP, M02 ở `bbox=106,10,107,11`, `limit=2` trả hai trang gồm 2 + 2 tuyến, không trùng. Khi đổi sang `bbox=106.5,10.5,107,11`, trang đầu trả 2 tuyến. M01 trả danh sách rỗng ở cả hai vùng cho cả hai vai trò, nên nội dung từng ghim vẫn cần kiểm với dữ liệu có điểm.
- **C09.** Phản hồi đọc danh sách thông báo rỗng có `unreadCount` và `asOf`. Phạm vi kiểm chứng trên đây là các lượt đọc API. Nghiệm thu giao diện và luồng ghi giữ `UNKNOWN`.

| Phiếu | Phạm vi PM29 đã bàn giao và phần còn mở |
|---|---|
| C01–C02, M01–M02 | `maps.md` hướng dẫn nối đúng phiên bản W07, đọc bề rộng lịch sử hoặc nháp, mật độ W16 theo ngày và hai API vùng nhìn. Bề rộng nháp lấy từ lần đọc cùng ETag. W16 tổng hợp cả tuyến theo ngày. |
| C03–C07 | `operations.md` và `maps.md` mô tả lịch và ưu tiên, `dayCounts`, bộ lọc `queue` của SUP, `ready` và `distinctCaseCount` của PM, nguồn ảnh Crew/Reporter, sắp xếp phía server và trường trên thẻ. Sau W31, đọc lại gói lấy `caseIds` rồi đọc Report. Tên Crew là tên hiện hành, còn lý trình sắp xếp là đầu đoạn. C06 có khóa sort theo từng API trong ba tài liệu. |
| C08–C10 | `communications.md` mô tả nhật ký với bộ lọc `action` và cảnh báo `PARTIAL`, tổng chưa đọc cùng lệnh đánh dấu theo dự án, bộ lọc chuyến PM theo AI hoặc yêu cầu bổ sung và `supplementLegs`. Nhật ký còn thiếu một số nguồn. Ảnh đại diện chặng và định nghĩa chỉ số thông báo “cần xử lý” vẫn mở. |
| **C11 còn mở** | Mã BE `54bf8afa` trong `CaseWorkflowRepository.cs` vẫn lọc `c.ProjectId == project`. QA gọi `GET /api/v1/cases` bằng SUP khi bỏ `projectId` nhận một Case chưa gán. Cần BE chốt cách đọc tương thích cho một dự án, tất cả Case được phép và chỉ Case chưa gán, gồm quy tắc gộp Case chưa gán và phân trang theo phạm vi. Tạm dùng lịch sử theo từng dự án. |

Các quyết định nghiệp vụ còn mở ở mục 4 gồm tỷ lệ duyệt/nghiệm thu SUP, hạn bảo hành đại diện toàn dự án và tiêu chí đúng/sai/bỏ sót AI.

## Hồ sơ yêu cầu và bằng chứng trước PM29

**17/12/2026 · Một tài liệu dùng cho cả hai vai trò.** Tài liệu này tổng hợp các phiếu Web chưa gửi. BE có thể xử lý từ đây mà không cần các bản ghi chú trước. Các tên trường và đường dẫn mới đều là đề xuất. Nếu hợp đồng hiện tại đã đáp ứng, xin chỉ rõ trường, cách gọi và một phản hồi mẫu đã ẩn dữ liệu cá nhân.

| Thứ tự | Việc cần BE xử lý | Phạm vi |
|---|---|---|
| P0 | Kiểm tra lại lỗi 500 từng xuất hiện ở Tổng quan PM, tra log và sửa nếu còn lỗi | L01 |
| P1 | Đối chiếu hoặc mở rộng API đang có cho bản đồ, lịch, hàng chờ, ảnh và sắp xếp. Làm rõ phạm vi Lịch sử phản ánh của SUP | C01–C06, C11 |
| P2 | Hoàn thiện thông tin trên thẻ, lịch sử thao tác, thông báo và chuyến bay | C07–C10 |
| API mới có điều kiện | Ghim lỗi nhiều dự án và đọc hình học nhiều tuyến. Chỉ thêm khi nguồn hiện có không đáp ứng | M01–M02 |

**Căn cứ.** Bản bàn giao PM13 `bebb11ce` gồm hướng dẫn và phần bổ sung `openapi.pm13.json`. Bản Supervisor API Screenflow và bản tin Web QA 16:05 dùng `1da39eb9`. Đã đối chiếu với màn HTML PM/SUP và kiểu dữ liệu Web. OpenAPI PM13 chỉ mô tả phần bổ sung, nên trường vắng trong đó chưa đủ để kết luận server thiếu. Đợt tổng hợp này không gọi API thật.

**Quy ước.** `A = /api/v1`, `P = A/projects/{projectId}`, `C = A/cases/{caseId}`, `G = P/repair-packages/{packageId}`. Mã ngắn dùng để hiển thị và tìm kiếm. UUID dùng để đọc hoặc ghi đúng đối tượng. Mọi truy vấn phải giữ phạm vi dự án, quyền theo vai trò và phiên bản của nguồn.

## 1. L01 · Kiểm tra lỗi Tổng quan PM trước khi thêm tính năng

**Bằng chứng QA trước đây, chưa tái kiểm ở thời điểm lập file.** Ngày 17/12/2026 khoảng 16:18–16:20 UTC+7, Web `goatH d6d10b1` trên `https://roadguard-web-goath.vercel.app`, BE theo bản tin `1da39eb9`. PM đăng nhập được, `GET A/projects` trả 200. `GET A/projects/operations/summary` trả 500 `internal_error` khi bỏ `projectIds` và khi gọi riêng 3/6 dự án. Ba dự án còn lại trả 200. SUP cùng môi trường đọc tổng và từng dự án trong 11 dự án đều 200, kể cả ba dự án trên.

| Phạm vi gọi summary | correlationId để BE tra log |
|---|---|
| PM, tất cả dự án | `ef405e31-d50b-42c3-a376-3925888ee2a8` |
| PM, dự án đơn lỗi thứ nhất | `b18afa0b-5bd6-4420-ba02-2af806e89fba` |
| PM, dự án đơn lỗi thứ hai | `302d64eb-2c8d-48ed-9ab3-3c13c21c04a6` |
| PM, dự án đơn lỗi thứ ba | `5db595ff-4126-4d00-aa23-2dd99d58705c` |

**Cách kiểm lại.** Dùng PM QA có quyền, đọc danh mục, gọi summary toàn bộ rồi lặp `?projectIds={UUID}` cho từng dự án. So sánh với SUP có cùng quyền trên dự án đó. Xin kiểm tra nhánh tính số liệu theo vai trò. Kết quả cần đạt là HTTP 200 đúng phạm vi, trả được chỉ số, tiến độ, tuyến và bảo hành theo dữ liệu hợp lệ. Khi lỗi, Web giữ trạng thái chưa biết, không biến thành số 0. Nếu đã sửa, xin cho biết bản triển khai và kết quả kiểm lại.

## 2. Các API hiện có cần đối chiếu hoặc chỉnh

### C01 · Điều phối SUP và bề rộng đúng phiên bản

| Màn và thao tác | API đang có | Yêu cầu |
|---|---|---|
| Điều phối → chọn Report → tô sáng ứng viên | W07 `GET C/routing?reportId=…` và `GET A/company/road-map?bbox=…&includeHistorical=…&limit=…&cursor=…` | Xin chỉ rõ khóa nối `candidates[].routeId` tới phiên bản đoạn được đánh giá tại `evaluationVersion`. Nếu thiếu, bổ sung tham chiếu phiên bản, tên dự án/tuyến và cách lấy tim tuyến, khoảng lý trình, bề rộng tương ứng. |
| Tim tuyến → xem phiên bản cũ | `GET P/road-sections/{roadSectionId}/versions/{routeVersionId}/geometry`, `GET P/road-sections/{roadSectionId}/versions/{routeVersionId}/segment-sets/{setId}`, `GET P/geometry-package?routeVersionId=…&segmentSetId=…` | Xin ví dụ ghép đúng phiên bản với `centerline` và các khoảng `fromM,toM,widthM`. Nêu hệ tọa độ, gốc lý trình và chiều tăng. Bổ sung các khoảng nếu chưa có nguồn đọc. |
| Duyệt hình học → xem trước bản trình | `POST P/road-geometry-drafts/{draftId}/preview` và `POST P/road-sections/{roadSectionId}/geometry-drafts/{draftId}/preview` | Xin xác nhận `GeometryPreview` có tim và bề rộng của đúng nháp đang duyệt. Nếu bề rộng chỉ có sau bước phân đoạn, chỉ rõ thời điểm có dữ liệu. |

W07 dùng UUID phiên bản đoạn công bố. W39 dùng UUID tuyến Crew R4. Web không dùng lẫn hai ID, không tự tính lại `eligible` và không mượn bề rộng hiện hành cho lịch sử hay nháp. Khi chưa nối được, Web chỉ ghim Report và hiển thị kết quả đánh giá của BE.

### C02 · Bản đồ tuyến → Mật độ theo ngày

`GET P/routes/{routeId}/density?from=…&to=…` (W16) là nguồn tổng hợp. `GET P/operations/defects` là nguồn điểm và danh sách. Xin ví dụ mỗi khối mật độ gồm tọa độ hoặc khoảng lý trình, số lỗi, phiên bản tuyến, múi giờ và quy tắc tính ngày cuối. Xác nhận W16 hỗ trợ những bộ lọc nào ngoài ngày. Nếu chỉ tổng hợp toàn tuyến, Web ghi rõ phạm vi đó. Chỉ mở rộng bộ lọc W16 khi cần khớp mật độ với loại lỗi, mức độ, trạng thái và đoạn đang lọc. Lỗi thiếu GPS vẫn hiện trong danh sách.

### C03 · Lịch và danh sách việc ưu tiên

- `GET A/projects/operations/schedule` và `GET P/operations/schedule`. PM13 đã xác nhận hạn `dueAt` thuộc `[from,to)`, phân trang bằng `nextCursor`. Bản nhiều dự án hỗ trợ lặp `projectIds`. Xin bổ sung nếu thiếu `title,crewId,crewName` trên từng việc, cho phép null khi chưa giao. Xin ví dụ các cặp `sourceKind,kind` theo vai trò. Web dùng `sourceKind,projectId,targetId` để mở đúng chi tiết.
- `GET A/projects/operations/priorities` và `GET P/operations/priorities`. Xin trả cùng tiêu đề ngắn và tên đội khi nguồn là nhiệm vụ. Giữ thứ tự ưu tiên do server tính.
- Nếu lịch cần hiện số chính xác trước khi tải hết trang, đề nghị thêm nhóm đếm theo ngày Việt Nam và loại việc cho toàn phạm vi truy vấn, ví dụ `dayCounts[]` gồm `date,kind,count`. Tách khỏi số dòng trang hiện tại. SUP không nhận `DRONE_MISSION`. PM đã có tên Operator và thiết bị khi được cung cấp.

### C04 · Bấm bộ đếm phải mở đúng tập hồ sơ

**SUP.** `GET A/projects/operations/summary` đã có `supervisor.pendingApproval,newPlans,resubmittedPlans,pendingAcceptance`. `GET P/operations/packages` có `waitingFor` trên dòng, chưa thấy bộ lọc tương ứng trong bảng query. Xin cung cấp cách gọi tương đương hoặc thêm `queue` với một trong bốn giá trị trên trước khi lấy trang. Giữ định nghĩa PM13 cho lần đầu/trình lại và điều kiện chờ SUP. Xin ví dụ gói chỉ Fast Track ở trạng thái SUBMITTED được tính vào tập nào. So sánh tổng khi dữ liệu đứng yên vì `asOf` không khóa hai lần đọc.

**PM.** `GET P/operations/verification-inbox` có `history,status`, DTO Web có `ready` theo dòng. Xin xác nhận cách lọc tab Sẵn sàng trên toàn bộ tập hoặc thêm `ready=true|false` trước cursor nếu cần. Xác định rõ cách đếm Case duy nhất khi có nhiều Report/điểm. Không đồng nhất tab này với tổng `pm.verificationCases` đang bao gồm cả Case chờ bằng chứng.

### C05 · Ảnh xem trước trên thẻ và hàng chờ

- `GET P/operations/tasks`, `GET P/operations/defects`, `GET P/operations/packages` và bốn API của C03. Đề nghị trường tùy chọn `previewEvidence` cho nguồn hiện trường, ví dụ `{"fileId":"<UUID>","sourceId":"<UUID>"}`. Trả null khi không có ảnh hợp lệ hoặc không có quyền. Với nhiệm vụ nhiều lỗi, ảnh trên thẻ lỗi phải thuộc đúng `defectId`. Tránh gọi chi tiết từng dòng chỉ để tìm ảnh.
- `GET A/operations/routing-inbox` và `GET P/operations/verification-inbox`. Với từng Report có quyền, đề nghị `photoFileId` gắn với `caseId,reportId` hoặc tham chiếu tương đương. Khi chỉ xác định được Case, Web chờ chọn Report. Chi tiết W07 đã có `photoFileIds`.
- Ảnh Reporter dùng W41 `GET C/reports/{reportId}/files/{fileId}`. Xin xác nhận có biến thể ảnh thu nhỏ qua URL cấp quyền hay chưa. Nếu thiếu, ưu tiên mở rộng đường tải hiện tại. Với ảnh hiện trường, dùng nguyên cơ chế W35. Không trả URL gốc cố định hay trộn quyền hai nguồn.

### C06 · Sắp xếp và tìm kiếm trên toàn bộ kết quả

Xin công bố các khóa và chiều sắp xếp đã hỗ trợ. Với khóa còn thiếu, đề nghị mở rộng query hiện tại. Cột phải là tiêu chí giao diện. BE có thể dùng tên tham số theo quy ước sẵn có.

| API danh sách GET | Tiêu chí cần hỗ trợ |
|---|---|
| `P/operations/tasks`, `P/operations/results`, `P/operations/packages` | Mã tăng/giảm, hạn nhiệm vụ, thời điểm nhận hoặc chấp nhận kết quả theo nhãn được chọn, ngày trình gói |
| `P/operations/defects`, `P/operations/routes` | Mã lỗi, mức độ theo thứ tự nghiệp vụ, lý trình theo tuyến, tên tuyến |
| `P/members`, `P/operations/members` | Tên hiển thị tiếng Việt |
| `A/operations/routing-inbox`, `P/operations/verification-inbox`, `A/cases`, `C/reports` | Mã Case/Report, lúc vào hàng chờ, số Report theo Case nếu có |
| `P/offline/packages`, `A/notifications/operations`, `P/exports`, `P/reports/items` | Thời gian nhận hoặc tạo, mã nghiệp vụ nếu có |
| `A/drones`, `P/retention/evaluations` | Số sê-ri, mẫu thiết bị, mã đánh giá nếu có. Drone cần tìm theo số sê-ri xuyên trang |
| `P/validation-runs` | Sắp xếp riêng lần kiểm định và cặp đối chiếu, chỉ đặt lại offset bên thay đổi |
| `P/operations/drone-missions` (PM) | Mã chuyến và hạn nộp |

Đã thấy `GET A/projects` có `sort=name`, `GET A/users` có `sort`, `GET P/reports/timeline` có `sort=newest|oldest` cho Project. Giữ mặc định cũ khi không truyền. Lọc quyền, tìm kiếm và sắp xếp trước phân trang. Dùng khóa phụ ổn định như UUID khi bằng nhau, quy định vị trí null. Đổi bộ lọc hoặc thứ tự thì Web bỏ cursor cũ. Không suy thứ tự toàn bộ từ một trang.

### C07 · Thông tin trên thẻ và liên kết sau nghiệm thu

- `GET P/operations/tasks` và W18 `GET P/crew-tasks/{taskId}`. Xin tiêu đề ngắn khi có, cách lấy tên đội tại thời điểm giao và nhãn phiên bản chính sách đã ghim. Danh sách Web đã có `crewName`. Không lấy phiên bản chính sách mới nhất thay cho phiên bản đã ghim.
- `GET P/operations/results`. Xin xác nhận hoặc thêm `taskCode,defectCode,severity` khi liên kết hợp lệ. Web đã có `canReview` trong DTO và tiếp tục dùng quyền BE trả về. Không cần thêm API lấy ảnh hay số đo cho thẻ này.
- `GET P/operations/packages`. Xin cách lấy tên tuyến và nhận biết gói có cả NORMAL và Fast Track ngay trên dòng, ví dụ số mục mỗi loại. W26 đã có mã gói và chi tiết.
- Sau `POST G/final-confirmation` (W31), xin chỉ rõ nguồn liệt kê Case/Report chịu tác động cho cả trường hợp mở gói trực tiếp. Nếu chưa có, đề nghị trả tham chiếu theo quyền trên biên nhận hoặc lần đọc lại gói. Web dùng `GET C/reports` để đọc tiến độ thực tế của từng Report. Nếu chưa có tham chiếu, Web làm mới danh sách liên quan mà không tự gán trạng thái công bố.

### C08 · Nhật ký xuyên suốt nghiệp vụ

`GET P/reports/timeline` đã đủ dựng trục thời gian. Xin liệt kê các sự kiện đã được gom vào nguồn Project. Nếu chưa bao phủ, đề nghị bổ sung điều phối, giao Crew, nộp kết quả, duyệt/trả gói, làm lại, nghiệm thu và công bố từng Report. Cần ID sự kiện, thời gian, vai trò hoặc tên người thao tác theo quyền, hành động, loại nguồn, UUID, mã hiển thị và trạng thái trước/sau khi có. Xin bộ lọc chính xác `action` nếu cần tìm toàn bộ lịch sử. Giữ cảnh báo PARTIAL, phân trang ổn định và quyền của nguồn.

### C09 · Thông báo theo dự án

`GET A/notifications/operations` đã lọc theo dự án và đã đọc. Xin xác nhận có tổng chưa đọc cho phạm vi đã chọn hay chưa. Nếu cần, bổ sung `unreadCount` cùng mốc chụp dữ liệu. `POST A/notifications/read-batch` hiện mô tả `through,limit?,snapshotVersion?`. Nếu thao tác được giới hạn theo dự án, xin cách truyền phạm vi hoặc bổ sung `projectId` tùy chọn với kiểm tra quyền. Khi chưa có hỗ trợ, Web phải ghi rõ tác dụng toàn hộp thư. Chỉ số “cần xử lý” phải có định nghĩa riêng trước khi thêm.

### C10 · Chuyến bay và AI của PM

`GET P/operations/drone-missions`. Xin xác nhận khả năng lọc `aiState` và `needsSupplement` xuyên trang. Nếu thiếu, đề xuất bổ sung các bộ lọc đó và tóm tắt chặng đang yêu cầu bổ sung gồm `legId` và trạng thái để mở đúng chặng. PM vẫn đọc lại W33 trước thao tác. Nếu có ảnh đại diện chặng, xin tham chiếu ảnh gắn đúng clip và phiên bản được phép xem. Chưa đề nghị mở quyền phát clip lịch sử, giao thiết bị từ PM hoặc mở AI cho SUP.

### C11 · SUP → Lịch sử phản ánh theo phạm vi dự án

**Đã xác nhận qua mã BE (`CURRENT_VERIFIED`).** Screenflow Supervisor `1da39eb9`, dòng 89 (SWG-021), hướng dẫn chỉ gửi `projectId` cho `GET /api/v1/cases` khi người dùng giới hạn theo dự án. Tại cùng commit, `RoadGuardSystem.Repositories/Implementations/Cases/CaseWorkflowRepository.cs:71–78` trả 403 `access_forbidden` cho vai trò ngoài SUP khi thiếu dự án. Với SUP, truy vấn luôn áp dụng `c.ProjectId == project`, nên bỏ `projectId` chỉ lấy Case chưa gán dự án. Nếu Web dùng cách gọi này cho mục “Tất cả dự án”, các Case đã gán dự án sẽ vắng khỏi lịch sử ngay cả khi SUP có quyền xem. Danh sách có thể rỗng nếu tập chưa gán không có Case khớp bộ lọc.

**Cách dùng tạm.** SUP chọn một dự án có quyền xem. Web gửi `projectId` của dự án đó và hiển thị lịch sử theo dự án đã chọn.

**Đề nghị BE xác nhận hợp đồng (`PROPOSED`).** Xin chỉ rõ cách gọi tương thích ngược cho ba phạm vi của SUP gồm một dự án, tất cả Case trong phạm vi được phép xem và chỉ Case chưa gán dự án. Giữ hành vi của cách gọi hiện tại với và không có `projectId`. Xin BE xác nhận tập tất cả có bao gồm Case chưa gán mà SUP được phép xem hay không. PM tiếp tục bắt buộc gửi `projectId` và chỉ được đọc dự án có quyền. Áp dụng `status` và `search` trong phạm vi đã kiểm quyền trước khi phân trang theo `pageSize`. Cursor chỉ dùng tiếp với cùng phạm vi, dự án và bộ lọc. Khi đổi các điều kiện này, Web bắt đầu lại từ trang đầu. Xin BE xác nhận cách gọi và cách xử lý cursor sai phạm vi trước khi Web tích hợp.

### L01 · P0 · QA trực tiếp qua API tái hiện lỗi Tổng quan PM

**Bằng chứng thực tế (`CURRENT_VERIFIED`).** Lúc 21:35:23 ngày 17/12/2026 (giờ Việt Nam, UTC+7), QA gọi trực tiếp API với `Origin: https://roadguard-web-goath.vercel.app`. Với PM, `GET /api/v1/projects/operations/summary` khi bỏ `projectIds` lặp lại lỗi HTTP 500 `internal_error` trong hai lần gọi. `correlationId` ghi nhận để tra log là `dfd7a820-e45e-44df-a95c-0f7d33d8da07`.

| Kiểm tra đối chiếu cùng đợt QA | Kết quả |
|---|---|
| PM gọi `GET /api/v1/projects` | HTTP 200 |
| PM gọi summary với `projectIds` chứa một dự án được phép xem | HTTP 200 |
| SUP gọi summary khi bỏ `projectIds` | HTTP 200 |
| PM và SUP đăng nhập, đọc phiên và gia hạn phiên | HTTP 200 cho từng thao tác |
| PM và SUP đăng xuất | HTTP 204 |

**Đề nghị BE xử lý P0.** Tra log theo `correlationId` và thời điểm trên để xác định nguyên nhân, rồi sửa truy vấn tổng hợp nhiều dự án cho PM. Giữ phạm vi dự án và quyền hiện hành của từng vai trò.

**Nghiệm thu.** Gọi lại summary bằng PM khi bỏ `projectIds` và khi truyền từng dự án được phép. Các lần gọi trả HTTP 200 và số liệu chỉ tính trên tập dự án tương ứng mà PM được phép xem. Kiểm tra dự án ngoài quyền bị xử lý đúng hợp đồng hiện hành và số liệu tổng không chứa dữ liệu từ dự án đó. SUP gọi summary khi bỏ `projectIds` tiếp tục nhận HTTP 200 với dữ liệu theo quyền SUP. Gửi phiên bản BE đã triển khai và kết quả kiểm lại.

## 3. Hai API mới chỉ đề xuất khi chưa thể dùng nguồn hiện có

Tên đường dẫn dưới đây để thảo luận. Đề nghị BE ưu tiên dùng lại API tương đương và trả ví dụ nếu đã hỗ trợ.

| Mã | GET đề xuất | Đầu vào và đầu ra tối thiểu | Khi nào cần |
|---|---|---|---|
| M01 | `A/projects/operations/defect-pins` | `bbox`, `projectIds` lặp, `status`, `limit,cursor`. Mỗi điểm có `projectId,defectId,defectCode,coordinates` theo thứ tự kinh độ, vĩ độ. Trả `nextCursor`. | Tổng quan tất cả dự án cần ghim lỗi đã xác nhận trong vùng nhìn. `mapRoutes[].start` chỉ là ghim đầu tuyến. Nếu chỉ xem từng dự án, dùng `P/operations/defects`. |
| M02 | `A/projects/operations/route-geometries` | `bbox`, `projectIds` lặp, tùy chọn `routeIds`, `limit,cursor`. Trả `projectId,routeId,geometryVersion,centerline,sections[]` cùng cấu trúc W39 và `nextCursor`. | Chỉ cần khi phải vẽ đồng thời nhiều tuyến và `A/company/road-map` hoặc API khác chưa trả đủ hình học R4 theo vùng nhìn. Nếu chỉ vẽ tuyến đang chọn, dùng W39. |

Cả hai chỉ đọc dữ liệu trong phạm vi tài khoản được phép. Xin quy định kích thước vùng, giới hạn trang, thứ tự tọa độ, xử lý khi đổi vùng và các phiên bản. M02 không thay nguồn W07 hay bản chụp W33. Không dùng M01 để thay cho danh sách lỗi thiếu GPS.

## 4. Phần đã có và quyết định nghiệp vụ còn mở

| Nội dung | Cách xử lý |
|---|---|
| Bề rộng tuyến hiện hành | W39 `GET P/routes/{routeId}` có `geometryVersion,centerline,sections[].fromM,toM,widthM,roadSectionVersionId`. Web dùng MapLibre dựng hai mép hở, mỗi bên cách tim nửa bề rộng. Không cần API vẽ riêng. |
| Lịch, bộ lọc, xem ảnh, quay lại | Web lo lịch tháng/tuần, phím tắt, vị trí bộ lọc, popup, lưu trạng thái, mở rộng bản đồ và giao diện nhật ký. |
| Mã và kết quả | PM13 đã có mã 5 ký tự cho nhiệm vụ, chuyến, lỗi, kết quả, gói, Case và Report. Kết quả đã có `revisionId,measurements,before[],after[]`. W35 dùng cặp file/nguồn và thêm `thumbnail=true` vào URL giữ nguyên proof. |
| Nghiệm thu | W29 `GET G/execution` đã có `currentRoundRequiredCount,currentRoundReceivedCount,rounds[],canConfirm`. W31 có NORMAL dùng vòng và ETag W29. Gói chỉ Fast Track dùng W26 và bỏ vòng. Tiến độ từng Report đã có ở `GET C/reports`. |
| PM Drone, quản trị SUP và kiểm định | W33 dùng bản chụp tuyến khi giao. SUP tra cứu danh mục qua W01. RPT-09 đã có `GET P/validation-runs` với hai offset độc lập và `GET A/validation-runs/{runId}`. |
| Chờ chốt nghiệp vụ | Tỷ lệ duyệt/nghiệm thu SUP cần tử số, mẫu số và quy tắc tính trình lại. Bảo hành cần xác định phạm vi trước khi sắp theo hạn, không lấy ngày lớn nhất thay toàn dự án. Biểu đồ đúng/sai/bỏ sót cần nguồn nhãn và tiêu chí đối chiếu. Chưa yêu cầu xây API cho ba nội dung này. |

## 5. Kiểm tra khi BE bàn giao

| Mã | Tình huống và kết quả cần đạt |
|---|---|
| L01 | Đọc toàn bộ và từng dự án bằng hai vai trò như mục 1. Đối chiếu dữ liệu tổng theo đúng quyền. |
| C01–C02, M01–M02 | Cùng tuyến có hai phiên bản khác bề rộng, thêm nháp chưa có bề rộng. Đổi Report cùng Case, đổi phiên bản và vùng nhìn. Không ghép nhầm tuyến, ảnh hay dự án. Đổi ngày mật độ và thử lỗi thiếu GPS. |
| C03 | Có việc sát 00:00 giờ Việt Nam, đúng mốc kết thúc, cùng hạn qua hai trang và tuần qua năm mới. Không đếm trùng, không tính mốc kết thúc. SUP không nhận chuyến bay. |
| C04, C06 | Đặt giới hạn 2, có hồ sơ khớp nằm ở trang sau theo thứ tự cũ. Kiểm tra gói mới, trình lại, hỗn hợp, chỉ Fast Track và Case nhiều điểm. Đổi thứ tự, lọc và đọc tiếp không trùng hoặc bỏ sót. |
| C05, C07 | Nhiệm vụ nhiều lỗi, hai Report khác ảnh, không có ảnh, thu hồi quyền, lỗi thumbnail. Sau W31, hai Report gắn lỗi đã xong và một Report còn chờ phải có tiến độ riêng. |
| C08–C10 | Hai sự kiện cùng giờ qua ranh giới trang. Đánh dấu đã đọc ở A không đổi B nếu gửi phạm vi A. PM mở đúng chặng cần bổ sung và đọc lại sau khi clip bị thay. SUP bị giới hạn đúng quyền. |
| C11 | Chuẩn bị Case ở hai dự án SUP được xem, một dự án ngoài quyền và Case chưa gán. Kiểm tra SUP chọn một dự án chỉ thấy Case của dự án đó, phạm vi tất cả có dữ liệu từ cả hai dự án được phép và xử lý Case chưa gán theo quy tắc BE xác nhận, còn phạm vi chỉ chưa gán và cách gọi cũ bỏ `projectId` chỉ có Case chưa gán. Kết hợp `status` và `search` với `pageSize` nhỏ và đọc nhiều trang để kiểm tra quyền, bộ lọc và kết quả không trùng hoặc sót. Thử dùng cursor cũ khi đổi dự án, phạm vi hoặc bộ lọc và xác nhận BE từ chối theo hợp đồng. Kiểm tra PM đọc được dự án có quyền và nhận 403 khi thiếu `projectId` hoặc gọi dự án ngoài quyền. |

**Cách phản hồi đề nghị.** Với mỗi mã, cho biết đã có và cách gọi, cần sửa, cần thêm, hay chờ quyết định. Khi thay đổi, gửi ví dụ request/response đã ẩn thông tin cá nhân, quy tắc quyền và phân trang, cập nhật OpenAPI, phiên bản triển khai và kết quả kiểm thử. Ưu tiên phản hồi L01 và C01–C06 trước.
