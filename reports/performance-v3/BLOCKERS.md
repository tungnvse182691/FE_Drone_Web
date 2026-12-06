# Blockers

`dbf15ab`: Thử lại cùng preview 4420 bằng quyền mạng phù hợp đã hoàn tất ba lượt Dashboard hợp lệ và một lượt PM AI 252. Lỗi EACCES ở lần chạy sandbox được xác định là giới hạn môi trường local; timeout/ECONNRESET sau idle ở checkpoint trước chưa được cô lập. Full Data Ready AI vẫn 34856 ms với 252 GET facts theo contract hiện hành. [Benchmark](BENCHMARK.md)

Dashboard Sup trên cùng build tái hiện `incomplete-overview` và `repair-summary-unavailable`. Thiếu giá trị nghiệp vụ ở nguồn tổng quan chiều dài và chỉ số hạng mục. T2/T3 vẫn chưa xác định. [Benchmark](BENCHMARK.md)

## Trạng thái kiểm chứng ngày 06/12/2026

- Transport: 4420 hoàn thành 9 WebSession ẩn danh và 5 lượt Dashboard đúng TLS. Sau các lượt thành công, 2 GET `/api/v1/auth/web/session` qua preview timeout và `ECONNRESET` (client chủ động đóng sau 6/8 giây, không có response hoặc correlation ID). Ubuntu trực tiếp trả 401 `application/problem+json`, correlation ID `bf3a353c-0322-4cad-9a2f-5b2c65ac346a`. Chưa xác định nguyên nhân nội bộ upstream hoặc vòng đời agent. `BLOCKED_EXTERNAL` áp dụng cho các lượt timeout, không suy rộng sang lỗi Backend HTTP 500 có correlation ID.
- P03: đã có A/B hợp lệ của Dashboard PM, không còn blocker quyền đọc PM. Tốc độ vẫn `TARGET_NOT_MET`; F5, quay lại, retry và invalidation cần các ca độc lập.
- P01: khởi động lại preview cùng port và đổi output sang file cho phép một lượt PM 252 hoàn tất, 252 facts HTTP 200, 7 current decision HTTP 200 và T2 facts/state 41,186 s. Lượt Playwright video kế tiếp timeout sau xác minh session; chưa đo được frame/GPS. Chưa xác định nguyên nhân timeout điều hướng.
- P03 Sup: lượt cuối 4420 timeout tại login (runner chưa ghi được HTTP response nào), không có mẫu T1/T2/T3 hoặc correlation ID. Mẫu cũ về overview thiếu số liệu vẫn là bằng chứng gần nhất. Chưa thể phân loại đây là lỗi quyền hay lỗi ứng dụng Backend.
- T16/T17 và các lệnh ghi dự án, upload, geometry publish, FIELD/Normal/Fast Track/Sup nghiệm thu: `BLOCKED_FIXTURE` cho tới khi có định danh tài nguyên được phép ghi, trạng thái đủ điều kiện và đúng actor. Hai PDF demo và hai draft tim tuyến hợp lệ cục bộ chưa xác lập quyền ghi trên dự án đang dùng.

P01 trên job PM Kênh Đông vẫn cần 252 GET facts qua API hiện có. Kết quả danh sách hiện chỉ có ID, loại, độ tin cậy và tham chiếu frame. Chưa xác minh được endpoint danh sách hoặc batch trả đủ scope, source version, geometry, bbox và state. Sau khi giảm current decision 252 → 7, Full Data Ready còn 33,794 s trong một lượt Chrome. Kết quả 5 giây vẫn `TARGET_NOT_MET`. Còn đo riêng mở lại và quyền truy cập xuyên vai trò. [Benchmark](BENCHMARK.md)

V3-B01 cũng chặn benchmark P03/P04 PM với dữ liệu thật. Cần PM có ít nhất một dự án trong phạm vi và có dữ liệu khảo sát, kết quả AI hoặc gói sửa chữa để đo mốc Dashboard. Ca chi tiết dự án cần dự án có quyền đọc thành viên và vòng đời.

| ID | Phạm vi | Endpoint | HTTP | Correlation ID |
| --- | --- | --- | ---: | --- |
| V3-B01 | Dataset lịch sử 1, PM | GET /api/v1/datasets/{datasetId} | 404 | 13da8032-0697-482c-be0a-c60275c9a404 |
| V3-B01 | Task lịch sử 1, PM | GET /api/v1/survey-tasks/{taskId}/datasets?limit=50 | 404 | a597dfca-4fb0-44a6-ab2d-ecdc5fb7e11f |
| V3-B01 | Dataset lịch sử 2, PM | GET /api/v1/datasets/{datasetId} | 404 | 1f5ef289-702e-4ece-9bb6-95333aa57107 |
| V3-B01 | Task lịch sử 2, PM | GET /api/v1/survey-tasks/{taskId}/datasets?limit=50 | 404 | 717cd867-f7e4-48f9-92e3-f97269655b62 |

Login qua preview 4405 thành công và cả hai fixture lịch sử chưa đọc được. Chưa xác định tài nguyên bị xóa hay nằm ngoài scope hiện tại. Cần tìm dataset thật được cấp quyền để probe 10/25/50/100 và đo 252. Chưa thay page size dựa trên benchmark cũ.

Probe sau đó xác nhận PM nhận 200 với 0 dự án tại GET /api/v1/projects, correlation ID `ffd6b378-56b3-4994-8cd5-783762d172f5`. Sup nhận 200 với 8 dự án ở trang đầu, correlation ID `19f02538-33ff-4a49-b0d5-7901c8d1ba0a`. Job Sup 156 phát hiện dùng được để đo pagination và candidate. Fixture 252 có quyền PM vẫn chưa xác định được.

| ID | Phạm vi | Endpoint | HTTP | Correlation ID |
| --- | --- | --- | ---: | --- |
| V3-B02 | Facts AI, đối chứng Sup cùng job 156 | GET /api/v1/projects/{projectId}/ai-candidates/{detectionId} | 500 | `39a2f777-c14a-4d8b-86bb-4df71af676d8`, `68e1c4ff-b14a-421b-b611-94b159005e1b`, `7e9b4e49-37e3-4e9d-ab1c-e19422ca4d96` |

Checkpoint FE `0387f52` cũng ghi nhận một HTTP 500 trong nhóm facts/decision trên lượt chi tiết chưa hoàn tất. Trace lượt FE thiếu correlation ID. Chưa xác định được nguyên nhân 500 hay mức đồng thời nào làm tỷ lệ lỗi thay đổi.

Probe toàn job xác nhận HTTP 500 tại cả bốn mức đồng thời. Correlation ID mẫu theo cap 4/6/8/12 lần lượt là `dc4818fa-3cd5-4875-b3dd-9f8f91abf8b7`, `7bc33331-3300-4535-99b0-1edf37b035f6`, `e031b405-23d5-411f-b8fe-778764b94ad8` và `fd591721-f660-496a-bc18-00e38e911b6a`. Một số lượt lỗi transport thiếu HTTP response. Chưa có đủ dữ kiện xác định nguyên nhân nội bộ Backend.

Cần fixture Sup có disposition và khiếm khuyết liên kết để đo GET decision/defect theo quyền. Nghiệm thu mutation PM cần tài khoản được cấp project và quyền ghi trên fixture kiểm thử.
Job Sup 156 vẫn có thể dùng cho phần P01 độc lập. Nghiệm thu 252 và thao tác ghi cần PM có quyền trên fixture kiểm thử như V3-B01. Mẫu chi tiết TASK Sup ở P05 chạy thành công trên fixture hiện có. P02/P09 còn thiếu trace runtime, chưa xác định blocker Backend cho hai thay đổi này.

P06-A chưa tìm thấy Case Sup có đồng thời `reportIds` và `defectIds` ở các trang đầu được dò bằng `GET /api/v1/cases?pageSize=100&projectId=…`. Cả tám scope trả HTTP 200. Fixture có phản ánh và chưa liên kết Defect dùng được cho phép đo loại GET trùng. Cần Case đọc được với ít nhất một Defect đã liên kết để đo phân loại có dữ liệu trên cả hai role.

P07-B: `GET /api/v1/projects/{projectId}/defects/{defectId}` trả 403 trên fixture Sup tìm từ danh sách nhiệm vụ FIELD. Trace thiếu error code và correlation ID. Cần fixture mà cùng vai trò đọc được cả Defect lẫn các nhiệm vụ FIELD để đo đầy đủ modal.

## Kiểm tra lại tài khoản PM trên Ubuntu

V3-B01 đã gỡ cho **quyền đọc 252**. Với tài khoản PM Kênh Đông được chỉ định, GET danh mục trả 8 dự án, 5 dự án có tên/mã khớp Kênh Đông. Trong phạm vi đó đã đọc 11 task, 8 dataset và 8 work. Đếm ID duy nhất theo trang, sau khi đối chiếu jobId và currentAttemptId, lần lượt được 156, 61, 157, **252**, 156, 56, 41 và 83. Cả 38 GET trả 200. Các 404 trước đó thuộc fixture cũ và lần đọc bằng PM khác. T16/T17 ghi nghiệp vụ thật vẫn cần một hạng mục được phép thay đổi, tài khoản PM được chỉ định cho kiểm tra đọc.

Job 252 thuộc dataset có một work. Thời gian cải thiện của tracker đọc nhiều work còn cần dataset có ít nhất hai work. Resume upload trên dữ liệu thật cần tệp PDF và journal VERIFYING/VERIFIED tương ứng. Mở ảnh nghĩa vụ cần item nhận chuyển có evidence khả dụng cho cùng role. Trace đã lưu trong thư mục tạm của máy.

PM Kênh Đông đã đọc đủ 252 facts và 252 current decision trên cùng một lượt. Phần chờ fixture ở các checkpoint trước chỉ còn áp dụng cho ca ghi T16/T17 và đối chiếu quyền trên cùng đối tượng. Ca đọc mất một response ở lượt đầu có `net::ERR_ABORTED` tại client, không có HTTP status/correlation ID để quy lỗi server.

Dashboard Sup có HTTP thành công nhưng thiếu chiều dài ở overview và một phần `repairItemsByStatus` trong phạm vi 8 dự án. PM có lượt GET packages lỗi transport. Ngoại tuyến cần dự án có thiết bị, hồ sơ đồng bộ và xung đột được cấp cho đúng role để kiểm phần chi tiết. [Mẫu đã lược định danh](runtime-samples.jsonl)

## Kết nối upstream của preview trong phiên PM Kênh Đông

Vite 6.4.3 tự tạo HTTP 500 rỗng `text/plain` khi proxy gặp lỗi trước response. Log TLS của request dataset ở R19 khớp nhánh này. Các HTTP 500 facts có correlation ID vẫn được theo dõi riêng tại V3-B02. Probe 96 lượt WebSession ẩn danh chưa tái hiện lỗi TLS, nên chưa đủ bằng chứng xác nhận pooling loại bỏ lỗi. [Benchmark](BENCHMARK.md)

R19 có hai lượt bị chặn trước khi đọc danh sách. `GET /api/v1/survey-tasks/{taskId}` trả 500 với `text/plain`, body rỗng và không có correlation ID. Ở lượt F5, task trả 200 nhưng `GET /api/v1/datasets/{datasetId}` trả 500. Log Vite của đúng request dataset ghi `Client network socket disconnected before secure TLS connection was established`. Log tương tự xuất hiện trên các request khảo sát, Case, gói sửa chữa và Nhật ký. Các 500 rỗng này được ghi theo đường preview. Chưa có HTTP response từ ứng dụng Backend để suy nguyên nhân bên trong Backend. Lượt thứ ba mở được cùng task/dataset và đủ 252 ID. [Mẫu theo lần chạy](runtime-samples.jsonl)

R47 trả timeline `PARTIAL` với 28 sự kiện ở lượt thành công. Cần dữ liệu có coverage đầy đủ để nghiệm thu toàn nguồn, đồng thời giữ nguyên hiển thị trạng thái giới hạn ở fixture này. [Benchmark](BENCHMARK.md)

## Cập nhật sau `9edd02c`

- T19 PM 252: lượt Playwright đúng route bị timeout khi chờ danh sách và facts. Trace ghi `net::ERR_ABORTED` ở client, thiếu HTTP status/correlation ID; chưa thể quy cho Backend. T19 còn cần frame, bbox, GPS và auto-pause trên PM/Sup.
- P03 Sup: GET `/projects/overviews` trả 200 nhưng mốc trước đó thiếu chiều dài đủ phạm vi. Contract ProjectOverview cho phép `totalLengthMeters` và `lengthAvailability` nullable. GET `/projects/{projectId}/reports/summary` trả metric `repairItemsByStatus` với `availability`; nếu thiếu hoặc PARTIAL/UNAVAILABLE không thể tính tổng toàn phạm vi. FE `76c46fd` hiển thị trạng thái thiếu dữ liệu thay vì tính phần có sẵn thành tổng. Cần response đầy đủ để nghiệm thu KPI Sup.

## Runtime follow-up trên `76c46fd`

- AI Review: PM session 200 nhưng hard navigation vào route thật kết thúc ở 0 hàng, không mount video; WebSession và các GET từ Dashboard bị hủy. Chưa xác định được nguyên nhân route/bootstrap, không quy cho player hoặc Backend. Trace `artifacts/v3-ai-final-runtime.jsonl`.
- Dashboard Sup: 8 dự án; `GET /projects/overviews` thiếu chiều dài đầy đủ và `/projects/{projectId}/reports/summary` thiếu metric khả dụng. T2 không đạt. Chưa có phân loại per-project đầy đủ do lượt runner bổ sung bị timeout tại login. Contract cho phép nullable và PARTIAL/UNAVAILABLE.
- Transport: preview chạy trong sandbox có `EACCES` ở WebSession, chạy được khi có quyền mạng. Không phải bằng chứng lỗi TLS của Backend. Các ca mutation còn cần fixture ghi được chỉ định.

P04 runtime (06/12): PM Kênh Đông login và catalog HTTP 200, 8 project; lần mở project tiếp theo timeout trong runner. Chưa đủ căn cứ quy lỗi Backend. Đợt đo đầu báo proxy EACCES do sandbox; đã khôi phục kết nối trên preview được phép. T22 ghi cần fixture có quyền nhập/lưu/trình/công bố và dữ liệu version/segment phù hợp.

P05: loạt A/B dùng chung runner Sup timeout ở selector đăng nhập trên preview bản trước và điều kiện hiển thị chi tiết trên bản sau. Một lượt riêng trên bản sau đã hiển thị phạm vi và đọc thành công các endpoint chính. Chưa có bằng chứng để quy lỗi Backend hoặc lấy mẫu đơn làm p50.


- P06/T24 còn thiếu đo cùng Case có nhiều Report trong phần matching của PM, xác minh ảnh được giải mã và Defect liên kết. Fixture đọc trong lượt này đến được phần đối chiếu tuyến nhưng chưa kích hoạt form Sup chưa phân công. Chưa có căn cứ runtime để kết luận GET routing-candidates trùng. Hai lượt deep link sau login nhận 500 ở GET WebSession. Proxy ghi `ECONNRESET` trước khi hoàn tất TLS, không có HTTP status/correlation từ upstream cho request lỗi. Điều hướng nội bộ xác minh được các GET nghiệp vụ.

- P07/T25 cần gói có lượt thi công được ghi nhận để kiểm đủ mốc bắt đầu/kết thúc và hiển thị nhiều lượt. Fixture đã đọc trả history HTTP 200 với 0 lượt. Các ca ghi ở T25/T26 cần fixture được phép. Hai timeout tải danh sách trước đó có lỗi proxy `ECONNRESET` trước hoàn tất TLS, lượt pin project đã đọc được.

- P08-E/T30: API hiện có tạo validation run theo ID cặp và đọc run theo ID. Chưa có reader danh sách mẫu/lượt kiểm định cho overview RPT-09. PM cần thêm một lượt đọc hợp lệ vì lượt A/B lần lượt hủy GET /projects và dừng ở WebSession `ECONNRESET`. T28/T29 và ca ghi T30 cần fixture riêng.

- P10/T20 `BLOCKED_FIXTURE` cho kiểm ảnh nhận chuyển và hủy GET khi đổi giữa hai nghĩa vụ thật. Sáu response lifecycle Sup thành công đều không có nghĩa vụ nhận chuyển đáp ứng contract. Hai response Sup và WebSession PM gặp HTTP 500 tại preview, không có correlation ID upstream. Cần một dự án có quyền đọc và nghĩa vụ nhận chuyển kèm ảnh.
- P01/P09 `BLOCKED_EXTERNAL` cho lượt PM mở AI nội bộ. `GET /api/v1/survey-tasks/{taskId}` nhận HTTP 500 rỗng và thiếu correlation ID. Log proxy của request ghi `ECONNRESET` trước khi hoàn tất TLS. Response dataset 200 nên không chặn lượt này. Lượt đọc WebSession trực tiếp Ubuntu tái sử dụng socket được sau 14 giây. Điều này chưa xác định nguyên nhân của reset gián đoạn hoặc idle timeout. Mục tiêu T13 vẫn `TARGET_NOT_MET` trên lượt hoàn tất 34,856 s.

- Playwright Sup dừng ca đổi tài khoản tại `GET /api/v1/auth/web/csrf` HTTP 500 khi logout, không có correlation ID upstream. Chưa gửi POST logout trong lượt này, chưa đủ kiểm cache cách ly qua hai tài khoản trong cùng browser context.
- Ba runner CJS cũ `check-triage-project-eligibility`, `check-fasttrack-forms` và `check-case-intake` dừng vì loader kiểm thử thiếu module `../versionEtag`, vốn được service import trước checkpoint. Bộ `node --test tests/*.test.mjs` và kiểm chuyên biệt viewport chạy đạt. Kết quả runner CJS treo không được tính vào regression đạt.

- `BLOCKED_EXTERNAL` cho lượt AI PM mở đúng workspace trên `17762bb`. GET detections đầu 200. GET trang kế tiếp và nhiều GET `/projects/{projectId}/ai-candidates/{detectionId}` nhận 500 từ preview. Log ghi `ECONNRESET` trước khi kết nối TLS hoàn tất. Các request reset thiếu HTTP status và correlation ID từ Ubuntu. T13 giữ `TARGET_NOT_MET` theo lượt đầy đủ 34,856 s.
- `BLOCKED_EXTERNAL` cho lượt đối chiếu modal PM và Dashboard Sup trên build mới. Session cả hai HTTP 200. PM GET `/profile` và `/me/phone-number`, Sup GET `/projects` nhận 500 rỗng từ preview. Log xác nhận lỗi trước TLS. Chưa có overview và summary để phân loại thêm từng dự án trong lượt Sup này.
- Lượt Sup lặp ca đổi phiên xác minh Research và RPT-09 có đủ tám dự án. Runner dừng khi chờ response POST logout. Trace này không có response logout hoặc correlation ID cho request đó. Chưa có bằng chứng PM sau logout trong cùng browser context.

- PM Kênh Đông có WebSession và GET danh mục HTTP 200, sau đó hết thời gian đợi selector Tim tuyến. Một GET geometry trong ca đổi dự án Sup trả 404 với correlation ID `e9bdf998-fbda-4b1e-af2e-2318a7159e5e`. Trace đầu ẩn các reference. Lượt kiểm riêng quan hệ ID timeout tại login. Nguyên nhân của 404 còn mở.

P05 F5 PM: runner phát sinh một GET sau reload và không phát sinh GET danh sách khảo sát trước timeout ở bước chờ lịch. Mẫu hiện tại chưa xác định được nguyên nhân. PM vào ngay và quay lại đọc đủ 21 hồ sơ. [Benchmark](BENCHMARK.md)

Preview P06 cũ timeout tại WebSession sau khoảng 15 giây, không có HTTP response tương ứng. Probe ẩn danh cùng endpoint trả 401 trực tiếp Ubuntu trong 764 ms với correlation ID `16b5eed6-231a-4370-9cea-80cf32e7ecc6`. Preview mới chạy cùng build P06 hoàn tất ca ảnh trên PM/Sup. Nguyên nhân của kết nối preview cũ còn mở. P07 còn cần gói nhiều hạng mục có lượt thi công thực tế để nghiệm thu đồng thời và đối chiếu thời điểm. [Benchmark](BENCHMARK.md)

P08/T30. Preview ghi `ECONNRESET` trước khi hoàn tất TLS ở GET `/api/v1/projects/{projectId}/work-package` và GET `/api/v1/auth/web/session`. HTTP 500 do preview trả về thiếu correlation ID upstream. Chưa có cặp runtime chuyển cùng tuyến giữa Báo cáo và Phân tích rủi ro. [Benchmark](BENCHMARK.md)

## P05 — Phạm vi nghiệm thu form khảo sát

Đã xác minh mốc hạn bằng dữ liệu thật trên PM Kênh Đông. Ca lập kế hoạch, tạo TASK và kiểm readback của T23 cần fixture được phép ghi. [Acceptance](ACCEPTANCE.md)

Loader Playwright từ TEMP gặp `EPERM lstat C:\Users\Admin\AppData`. Module có sẵn chạy được từ `scratch/v3-browser/node_modules`. Chromium giữ response thật tại CDP, dùng xác minh TLS hiện có của preview. Windows, manifest và lockfile giữ nguyên.

`BLOCKED_FIXTURE` cho phân trang thực tế. GET segment-set list HTTP 200 trên Kênh Đông trả `nextCursor` rỗng, correlation ID `408c3539-8bd9-4a13-a371-64c04a7f8422`. Runtime kiểm hủy ở trang đầu. Regression có `nextCursor` xác nhận không GET trang kế. Ca chia sẻ catalog T03 đã có trace riêng trong Benchmark.

## P06/P07 — Fixture liên kết và nhận chuyển

Hai Case có nhiều phản ánh trong dữ liệu đọc được đều có `defectIds` rỗng. Các gói Normal đã mở có lịch sử HTTP 200 và 0 lượt. Cần Case có report và Defect cùng được phép đọc, hồ sơ nhận chuyển có bản ghi nguồn và trách nhiệm hợp lệ, cùng gói có lượt thi công và bản nộp để hoàn tất T24/T25. Ca ghi cần fixture được phép. [Benchmark](BENCHMARK.md)

P07/T26 đã chạy được runtime chỉ đọc trên PM/Sup sau khi khởi chạy preview có quyền kết nối Ubuntu. Ca hủy khi đang đọc lịch sử có regression, còn thiếu fixture nghiệm thu để chạy nhánh lịch sử và bản nộp trên runtime. Các bước PM trình, Sup phê duyệt và nghiệm thu cần dữ liệu được phép ghi. [Acceptance](ACCEPTANCE.md)

P07/T25 · Lifecycle HTTP 200 trên PM có 0 nghĩa vụ nhận chuyển gắn hạng mục, correlation ID `c670c075-449a-466e-8235-2f50cba8aac3`. Cần hạng mục Fast Track nhận chuyển có currentBinding và quyền đọc nhiệm vụ dự án gốc để xác minh số GET và Crew bằng runtime. P08/T29 · Nhật ký Sup phát sinh GET timeline dự án đích, sau 16 giây trình duyệt vẫn chưa nhận response và ghi abort khi kết thúc lượt. Trace proxy ghi HTTP 200, TTFB 258 ms và correlation ID `3f36e274-ed05-40c1-ad69-b8bc4e56f3bf` cùng mốc lượt chuyển. Cần xác minh giao response và điều kiện chờ của runner trước khi quy lỗi. [Benchmark](BENCHMARK.md)

P08/T28 · Chưa đo cặp A/B trên hồ sơ Sup. Lượt bản trước qua login và mở modal nhưng một trong tám GET members includeHistory nhận HTTP 500 qua preview. Bản mới có lượt qua login rồi gặp HTTP 500 ở members/users trước khi mở modal, và lượt khác dừng tại GET WebSession chờ quá 16 giây. Trace browser thiếu correlation ID ứng dụng cho các lỗi này. Chưa xác định lỗi thuộc proxy hay Backend. T29 đã qua lượt Nhật ký Sup chạy riêng. [Benchmark](BENCHMARK.md)

P02/P07 · Bản dựng mới đã được Chrome xác minh khi runner và preview dùng quyền đọc chứng chỉ và kết nối hiện có. Lượt chạy trong sandbox trước đó dừng tại `ERR_CERT_AUTHORITY_INVALID`. T24/T25 vẫn `BLOCKED_FIXTURE` ở nhánh Case có Defect và gói có lượt thi công. Các GET Case quan sát được đều trả HTTP 200, không có cursor tiếp theo và không tìm thấy `defectIds` có giá trị trong các hồ sơ đã đọc. [Trace](../../artifacts/v3-repair-invalidation-runtime.jsonl)

- T26 đã có dữ liệu thật để mở hồ sơ đã xác nhận trên hai vai trò. Các ca PM trình, Sup xác nhận/từ chối, readback và ký cần fixture được chỉ định. Còn mở ca đối chiếu quyền trên hạng mục chờ xác nhận. [Benchmark](BENCHMARK.md)

P07/T26. Hai vai trò đã qua ca đọc hạng mục Fast Track chờ PM xác nhận cuối. Danh sách mỗi vai trò có sáu thẻ và không có hạng mục Normal “Chờ Giám sát xác nhận”. Ca này cần hạng mục Normal đã được PM ACCEPT và đang chờ Sup. Các lệnh xác nhận, từ chối, bổ sung và readback cần quyền thử ghi cụ thể. P08/T28. Ca đọc lịch sử phân công Sup đã qua trên cả hai build. Ca mời, đổi và thu hồi vai trò cần tài khoản kiểm thử được chỉ định. [Benchmark](BENCHMARK.md)

T25 `BLOCKED_FIXTURE` cho ảnh đo đạc và lịch sử nhiều phiên bản trên hồ sơ đã xem. Fixture Fast Track đọc được có hai ảnh BEFORE, một AFTER và 0 MEASUREMENT. T27 `BLOCKED_FIXTURE` cho xung đột và replay. GET devices của scope đã kiểm trả 200 với danh sách rỗng trước và sau reconnect. Cần batch có xung đột hoặc replay hợp lệ và quyền ghi được chỉ định. [Benchmark](BENCHMARK.md)

T24 kiểm lần lượt ảnh của hai phản ánh trên Case đã biết. Cả hai lượt ở preview hiện tại dừng trước khi điền form login. Proxy ghi `ECONNRESET` trước khi hoàn thành TLS cho `GET /api/v1/auth/web/session`, thiếu response và correlation ID của Ubuntu. Kết quả này chưa kiểm được ảnh của từng phản ánh. Các ca đã qua trước đó gồm ảnh nguồn đơn và hai dòng matching PM. [Acceptance](ACCEPTANCE.md)

P08/T29 · Ở lượt đầu trên bản dựng cuối, PM nhận HTTP 502 tại `GET /api/v1/auth/web/session`. Sup nhận HTTP 200 ở `GET /api/v1/projects`, correlation `4d3d5d0c-8290-4dbc-b402-50fc7d9f3eba`, sau đó runner hết thời gian chờ thẻ dự án. Lượt chẩn đoán kế tiếp xác định `GET /api/v1/projects/{projectId}/work-package` nhận 500 do preview trả về sau lỗi `ECONNRESET` trước TLS ở 5 dự án PM và 3 dự án Sup. Các request lỗi chưa có HTTP status hoặc correlation ID từ Ubuntu. Danh mục yêu cầu đủ work-package, nên màn hình báo lỗi trước khi mở tệp. Hai lượt đọc sau của mỗi vai trò đã vào được form trên `af174df`. Ca xác nhận căn cứ và phong tỏa cần fixture ghi được phép. [Trace trình duyệt](../../artifacts/v3-retention-file-runtime.jsonl) · [Trace proxy](../../artifacts/v3-survey-cancel-transport-recheck.jsonl) · [Benchmark](BENCHMARK.md)

P06/T24. Đã vượt qua blocker của ca đọc ảnh hai phản ánh. Case đã xác minh có `defectIds` rỗng. Cần hồ sơ có Defect liên kết và quyền đọc tương ứng để hoàn tất kiểm tra quyết định khi GET Defect phụ lỗi. [Acceptance](ACCEPTANCE.md)

P08/P10 · `BLOCKED_FIXTURE` cho runtime T31 trong bốn danh mục export PM trả HTTP 200, `items=[]`, không có `nextCursor`. Mẫu Kênh Đông có correlation ID `e244dcd5-02a8-4efe-8d78-509bae45d6d2`. Cần hồ sơ export `SUCCEEDED`, `expiresAt` còn hạn và quyền tải để xác minh manifest, SHA-256, hủy tải và bộ nhớ. Năm danh mục PM và WebSession Sup trả HTTP 500 qua preview, thiếu correlation ID upstream. Log preview có `ECONNRESET` trước khi hoàn tất TLS trong nhóm request tương ứng. Ca dữ liệu của các dự án này chưa xác định. [Trace trình duyệt](../../artifacts/v3-reports-export-runtime.jsonl) · [Trace proxy](../../artifacts/v3-survey-cancel-transport-recheck.jsonl)

Chromium trong sandbox dừng tại `ERR_CERT_AUTHORITY_INVALID` trên preview `4552`. Runner cùng module trong workspace qua được bước TLS khi dùng kho chứng chỉ người dùng Windows hiện có, không cần đổi trust store. Việc này độc lập với các reset upstream sau đăng nhập.

T32. Hai lần trên preview `4552` dừng ở `GET /api/v1/auth/web/session` HTTP 500 trước đăng nhập, log preview có `ECONNRESET` trước TLS. Probe ẩn danh sau đó qua preview trả HTTP 401 cùng correlation `29e022a7-86fe-43a0-8fa0-8afd3513b877`, Ubuntu trực tiếp HTTP 401 cùng correlation `9395bd13-0fa4-423c-8405-c3ccef5cc5e9`. Lượt trên tiến trình mới đọc thành công alias PM/Sup, nhưng Chromium hủy WebSession Sup khi hết thời gian chờ ở F5. Chưa quan sát response hoặc correlation ID ở lượt F5 đó. [Trace](../../artifacts/v3-reports-export-runtime.jsonl)

T31 `BLOCKED_FIXTURE` trên `953eca8`. GET danh mục export Kênh Đông trả 200, 0 bản ghi và hết trang, correlation `3aae12a9-da76-48bd-94b2-7befc340774b`. Cần quyền đọc hồ sơ export `SUCCEEDED` với hạn tải còn hiệu lực để nghiệm thu tệp thật. Regression đã tái hiện hủy từ consumer Phân tích rủi ro. [Trace](../../artifacts/v3-reports-export-runtime.jsonl)

T32 đã qua F5 Fast Track Sup tại Kênh Đông. T33/T36 Sup vẫn chưa có mẫu cặp ảnh hoặc vòng GIS. Runner visual báo timeout ở bước nhập email vì form đang chờ `GET /api/v1/auth/web/session`. Browser ghi `net::ERR_ABORTED` lúc đóng context và thiếu HTTP status/correlation upstream. Baseline PM có GET catalog và CRS trả 500 qua preview, thiếu correlation của Ubuntu. [Trace visual/GIS](../../artifacts/v3-t33-t36/runtime.jsonl)

P04/T06/T22 · `BLOCKED_EXTERNAL` cho lượt runtime trước/sau bản sửa hủy geometry. Baseline trình duyệt chờ WebSession 16 s rồi đóng context. Bản sửa nhận HTTP 500 từ preview trên `GET /api/v1/auth/web/session`. Probe cùng endpoint qua preview nhận 500 không có correlation ID, và qua Ubuntu trực tiếp bị `ECONNRESET` trước response HTTP. Ca runtime chưa chạm GET geometry và chưa có số đo. [Trace trình duyệt](../../artifacts/v3-confirmed-geometry-runtime.jsonl) · [Trace preview](../../artifacts/v3-survey-cancel-transport-recheck.jsonl)
