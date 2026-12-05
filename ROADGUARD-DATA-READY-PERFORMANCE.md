# RoadGuard Web — Điều hướng và hiệu năng media

Đo trên Chrome có giao diện tại 1366×768 bằng tài khoản PM và Supervisor trên Ubuntu. Bản tối ưu chạy từ Vite production build ở localhost. Vercel là môi trường đọc đối chứng. Baseline Git `0080d1f`, SHA mã nguồn đã đo `f4ec62d94211c050f2011e36474bd269d5313722`, nhánh `feature/roadguard-ui-performance`.

**Trạng thái nghiệm thu** — Các mẫu mở lịch sau tải trước dưới 200 ms. Mục tiêu cold load toàn Web, GET trùng bằng 0 và seek dưới 1 giây còn chưa đạt hoặc chưa đủ mẫu xác nhận. Tài khoản hiện tại không đọc được dự án `test dds2 sau refactor`. Đối chứng video sử dụng bản nộp thật tại Kênh Đông.

## Thay đổi theo cụm

| Commit | Cụm | File và phạm vi trọng tâm |
| --- | --- | --- |
| `9496d74` | Danh mục dự án đọc chung, render hàng sớm | `projectCatalog.ts`, `projectService.ts`, `projectQueries.ts`, `ProjectList.tsx`, `ProjectGridView.tsx`, `ProjectTableView.tsx` |
| `d9db74d` | Phát preview khảo sát READY trực tiếp bằng player, chuyển probe Range sang chẩn đoán lỗi | `sourceVideoService.ts`, `SourceVideoPanel.tsx`, `sourceVideoPreview.test.mjs` |
| `ba68b30` | Điều phối tải trước theo vai trò, tải trước JS route, phân lập số AI trên Dashboard PM | `officeWarmup.ts`, `App.tsx`, `OfficeLayout.tsx`, `client.ts`, `queryClient.ts`, `main.tsx`, các query options của menu, `officeWarmup.test.mjs` |
| `ae34b30` | Đọc chung danh sách gói và hạng mục giữa Gói sửa chữa và Nghiệm thu | `acceptanceService.ts`, `proposalReadModel.ts`, `useRepairProposalsState.ts`, `RepairProposals.tsx`, `AcceptanceList.tsx`, `EvidenceCloseoutDetail.tsx`, `acceptanceDisplay.test.mjs` |
| `f4ec62d` | Đọc chung PLAN/TASK theo dự án giữa Dashboard PM và lịch, cập nhật cache sau thay đổi lịch | `surveyPlanningService.ts`, `surveyService.ts`, `dashboardService.ts`, `SurveyRequests.tsx`, `CreateSurvey.tsx`, `dashboardProjectScope.test.mjs` |

`git diff --name-status 0080d1f..f4ec62d` liệt kê 59 file triển khai và test.

## Cache, tải trước và quyền

- QueryClient dùng chung dữ liệu danh mục dự án theo phiên và bộ lọc, duyệt hết trang khi màn cần danh mục đầy đủ. Danh sách Dự án hiện hàng và CTA trước khi tải xong nguồn bổ sung theo dự án. Chi tiết dự án dùng query riêng theo phiên và projectId. Metadata, thành viên, hồ sơ chi tiết và hình học được đọc ở phạm vi tương ứng với màn hoặc thao tác.
- Lịch và Dashboard dùng collection theo account, role, authEpoch, projectId và PLAN/TASK. Gói sửa chữa/Nghiệm thu dùng collection gói và hạng mục cùng scope, với version gói khi cần. Case, FIELD, Fast Track, thông báo, báo cáo, lưu trữ và nhật ký dùng query options của màn tương ứng trong lượt tải trước. Các bước đọc đối soát sau ghi tiếp tục lấy dữ liệu trực tiếp.
- Giữ thời hạn giữ cache 10 phút. Độ tươi tùy tài nguyên, mặc định 30 giây, một số danh mục 60 hoặc 120 giây. Khi mount lại, màn dùng dữ liệu còn hợp lệ trong cache và cập nhật nền nếu đã stale. Màn chưa có dữ liệu dùng trạng thái tải. Các nguồn có quyền thay đổi được loại khỏi cache khi API trả lỗi quyền thích hợp.
- Sau khi Dashboard có dữ liệu, scheduler xếp các menu theo vai trò. Tối đa hai GET nền đồng thời. Hover/focus menu ưu tiên chunk và query tương ứng. Hover hàng dự án ưu tiên thông tin tổng quan của hàng đó. Query có màn hình đang quan sát được nâng lên ưu tiên đọc chính. Chuyển menu, logout, mutation và phát video tham gia cơ chế hủy hoặc nhường request nền. Session isolation, CSRF, version/ETag mạnh yếu, `If-Match`, 412, idempotency và journal tiếp tục theo contract hiện tại.
- Ảnh vẫn đọc theo phạm vi nhu cầu và giữ cơ chế cache Blob hiện có, giới hạn dọn ảnh không còn sử dụng ở 24 ảnh hoặc 48 MiB. Phiên đo này có bằng chứng runtime cho video, chưa đo riêng tỉ lệ cache hit, số Blob URL và bộ nhớ native của ảnh.

## Dashboard và độ phủ route

`PMDashboard` và `SupDashboard` nạp khi đăng nhập hoặc vào trực tiếp. Các menu dưới đây đã đăng ký theo vai trò. Cột thời gian là lần đầu/quay lại trong một lượt ở `f4ec62d`, đơn vị ms. Dấu * cho biết mốc chỉ xác nhận danh mục hoặc một phần nội dung. Kết quả nhanh ở các dòng này chưa đủ để xác nhận nghiệp vụ sẵn sàng.

| Menu | Route theo vai trò | Dữ liệu tải trước / mốc quan sát | PM | Sup |
| --- | --- | --- | ---: | ---: |
| Dự án | `projects` | Danh mục và tổng quan hàng dự án. Mốc hàng có CTA | 75 / 172 | 73 / 48 |
| Đợt bay | `surveys` | PLAN/TASK. Ngày có hồ sơ trong lịch | 68 / 48 | 73 / 45 |
| Hộp thư | PM `ai-inbox`, Sup `cases` | Danh sách Case/nguồn theo dự án. Bộ đếm 6 hồ sơ | 128 / 58 | 95 / 41 |
| Điều phối nhanh | `fast-track` | Dự án, chính sách và phạm vi độ phủ theo quyền. PM đo tới danh mục, Sup tới hàng phạm vi | 119 / 64* | 93 / 36 |
| Gói sửa chữa | `proposals` | Gói và hạng mục. Mốc thấy hàng, độ phủ còn tải | 117 / 162* | 86 / 50* |
| Nghiệm thu | `acceptance` | Gói và hạng mục đủ phạm vi. Mốc trạng thái hạng mục từ Backend | 66 / 48 | 46 / 39 |
| FIELD và giao việc | `field-tasks` | Danh sách nhiệm vụ. Mốc hàng nhiệm vụ thật | 69 / 28 | 44 / 36 |
| Ngoại tuyến | `offline` | Tập dự án và nguồn theo màn. Mốc danh mục | 45 / 36* | 41 / 29* |
| KPI và báo cáo | PM `reports`, Sup `risk-analytics` | Danh mục chọn dự án. Báo cáo chi tiết theo thao tác | 73 / 36* | 51 / 43* |
| Thực nghiệm | `research-validation` | Dự án và nguồn nghiên cứu theo quyền. Mốc danh mục | 41 / 45* | 29 / 28* |
| Nhật ký | `audit-trail` | Danh mục và trang sự kiện theo dự án. Mốc danh mục | 47 / 50* | 35 / 40* |
| Lưu trữ, phong tỏa | PM `retention`, Sup `system-control` | Hồ sơ lưu trữ theo dự án, chi tiết khi mở | Xem kiểm tra bổ sung | Xem kiểm tra bổ sung |
| Nhân sự | `personnel` | Danh sách nhân sự theo phạm vi | 80 / 72 | 70 / 76 |
| Drone | Sup `drones` | Danh sách thiết bị, chi tiết khi mở | — | 31 / 30 |
| Thông báo | `notifications` | Trang đầu dùng chung với chuông thông báo | Xem kiểm tra bổ sung | Xem kiểm tra bổ sung |
| Tài khoản | `profile` | Hồ sơ API, đọc đơn vị công tác riêng | Xem kiểm tra bổ sung | Xem kiểm tra bổ sung |

Tim tuyến, chi tiết khiếm khuyết, thẩm định AI, nhiệm vụ chi tiết, giao việc theo hạng mục, bảo hành và bàn giao, chi tiết gói và nghiệm thu dùng route hoặc modal theo ID. Các màn này chỉ đọc dữ liệu sâu khi có đối tượng cụ thể. CTA chi tiết Dự án đã mở đúng URL trên cả hai vai trò và Back/Forward hoạt động trong mẫu. Chi tiết render sau 4.426 ms PM và 3.912 ms Sup. Bản đồ trên dự án chỉ định, hồ sơ chuyển giao và các thao tác phê duyệt chưa có kết quả benchmark mới theo từng route.

## Số đo điều hướng

Mốc A là mở sau khi harness xác minh WebSession, trước khi menu được chuẩn bị xong. B là mở sau khi có dấu tải trước thành công. C là quay lại khi còn tươi. D là quay lại sau thời gian stale. E là F5 ở route đích. Lần đăng nhập mới dùng context riêng ở A và B. Mốc Dự án là hàng có CTA. Mốc Đợt bay là ngày có hồ sơ từ API. Số GET tính từ lúc điều hướng đến ~350 ms sau khi hiện mốc và có thể bao gồm request nền. Dung lượng tính trên phản hồi đã hoàn tất trong cửa sổ đo. Giá trị 0 byte có thể do phản hồi đang bay.

| Màn / vai trò | Trước chia sẻ PLAN/TASK, `4394`, A/B/C/D/E (ms) | Bản cuối, `4396`, A/B/C/D/E (ms) | GET bản cuối, A/B/C/D/E |
| --- | --- | --- | --- |
| Dự án PM | 6.522 / 101 / 35 / 60 / 3.048 | 2.902 / 102 / 32 / 63 / 3.073 | 10 / 4 / 4 / 4 / 6 |
| Dự án Sup | 385 / 89 / 27 / 58 / 2.544 | 376 / 82 / 34 / 112 / 2.577 | 5 / 5 / 5 / 4 / 7 |
| Đợt bay PM | 8.500 / 78 / 22 / 66 / 5.012 | 6.984 / 78 / 27 / 54 / 6.279 | 22 / 2 / 1 / 6 / 18 |
| Đợt bay Sup | 3.429 / 67 / 28 / 88 / 5.291 | 3.487 / 181 / 43 / 90 / 5.889 | 16 / 2 / 1 / 6 / 18 |

Mỗi ô có một lượt trên từng SHA. Bản cuối ở mốc A của lịch có TTFB cao nhất **3.797 ms PM** và **1.331 ms Sup**. F5 lịch truyền **36.728 B PM** và **17.264 B Sup** dữ liệu API trong cửa sổ đo. Mốc B của lịch có tải chunk cần cho màn, **383.731 B PM** và **401.347 B Sup**. Phép đo tách thời điểm xuất hiện dữ liệu chính khỏi request phụ hoàn tất sau đó.

### Kiểm tra bổ sung

Các selector lấy mốc thẻ hồ sơ lưu trữ, nội dung inbox thông báo hoặc trạng thái tài khoản đã đọc. Mỗi ô có một lượt trên `f4ec62d`. Định dạng là URL trực tiếp / quay lại / F5, đơn vị ms.

| Màn | PM | Sup |
| --- | ---: | ---: |
| Lưu trữ, phong tỏa | 4.347 / 42 / 4.593 | 4.549 / 38 / 5.185 |
| Thông báo | 2.498 / 38 / 4.086 | 1.954 / 28 / 2.069 |
| Tài khoản | 3.532 / 36 / 3.539 | 3.968 / 20 / 3.999 |

### So sánh trước và sau

- Hai lượt baseline localhost `0080d1f` có mốc lịch chính tương đương. Lần đầu vào lịch sau Dashboard là **5.471 và 7.475 ms PM**, **5.459 và 7.498 ms Sup**. Median mô tả của hai mẫu là **6.473 ms PM** và **6.479 ms Sup**. Quay lại khi tươi là **273 và 238 ms PM**, **242 và 264 ms Sup**. F5 ghi được **6.631 ms PM**, **6.167 ms Sup** và một timeout mỗi vai trò. Vercel dùng đối chứng riêng, vào lịch lần đầu **1.938 ms PM**, **2.426 ms Sup**. Các lượt baseline và bản tối ưu có điều kiện warm-up khác nhau. Số mẫu từng nhánh còn thấp để báo p95.
- Lượt đối chứng Dự án qua URL trực tiếp, PM **50 → 36 GET**, **210.388 → 91.440 byte**. Sup **45 → 38 GET**, **180.162 → 75.988 byte**. PM lần đầu vào menu **59 → 19 GET**. Sup cùng mốc **18 → 48 GET**, với lần baseline bị hủy request tổng quan. Cả hai vai trò timeout khi đợi baseline hiện mốc Dự án ở lượt trực tiếp. Bản tối ưu trong lượt đó đạt **4.155 ms PM**, **4.614 ms Sup**. Không tính phần trăm cải thiện thời gian từ lượt timeout.
- Cùng harness, trước/sau chia sẻ PLAN/TASK giữa Dashboard và lịch, PM **17 → 8** GET PLAN cho 8 dự án, gồm **15 → 8** phản hồi 200 và **2 → 0** request bị hủy. Sup giữ 8 GET, 8 phản hồi 200. Tổng trong cửa sổ từ Dashboard tới lúc chuẩn bị lịch thay đổi **110 → 55 GET PM** và **35 → 35 GET Sup**. PM ở lượt trước chưa có dấu warm-up lịch, nên tổng GET và latency điều hướng mang tính mô tả. Bản `f4ec62d` ghi nhận **63 ms PM, 93 ms Sup**, cả hai **0 GET mới trước khi dữ liệu lịch xuất hiện**.
- Dashboard trước/sau chia sẻ PLAN/TASK trong cùng đợt đo là **10.264 → 9.910 ms PM**, **2.480 → 1.783 ms Sup**. Đây là một mẫu mỗi vai trò. Đối chứng Vercel baseline là **9.219 ms PM**, **2.180 ms Sup** trong lượt riêng. Chưa đủ để kết luận về biến động cold load trên Production.

### Chi phí tải trước và bộ nhớ

| Phiên F5 Dashboard | Menu có dấu hoàn tất trong cửa sổ 65 giây | Mốc cuối từ navigation start | GET | Phản hồi 200 trùng URL | API truyền | JS truyền | TTFB API cao nhất |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| PM | 11/15 | 61,18 s | 124 | 28 | 241.998 B | 979.768 B | 3.920 ms |
| Sup | 16/16 | 51,40 s | 95 | 6 | 263.318 B | 1.020.184 B | 1.914 ms |

Cửa sổ trên gồm Dashboard và tải trước. Dấu hoàn tất phản ánh hàm chuẩn bị đã resolve. Một số module chỉ chuẩn bị danh mục hoặc cache chung được dùng tiếp khi có projectId. PM có một GET hạng mục bị hủy trong cửa sổ. Khi chuyển nhanh qua Dashboard PM, hai URL `ai-mock-runs` đầu luồng đếm AI nhiều lần bị hủy khi unmount rồi bắt đầu lại khi mount. Chỉ số AI riêng trong Dashboard tiêu thụ AbortSignal, cần giữ ưu tiên điều hướng và hủy khi không còn màn quan sát. Trace hiện có chưa chứng minh có thể giữ các lượt đọc đó mà vẫn bảo đảm ưu tiên video và thao tác. Tổng GET trùng ở cấp phiên còn trên mục tiêu và bao gồm cả tái xác thực sau staleTime. Gói sửa chữa còn GET bổ sung cho phạm vi nghĩa vụ sau khi hiện hàng.

CDP lấy mẫu heap JS tối đa quan sát **19,46 MB PM** và **19,17 MB Sup** trong lượt chuyển menu. Sau menu cuối lần lượt **19,46 MB** và **19,17 MB**. Snapshot sau tải trước là **8,36 MB** và **8,26 MB**. Đây là mẫu tại các mốc điều hướng. Chưa đo đỉnh heap liên tục, RSS của Chrome, giải mã ảnh/video hoặc giữ ổn định qua nhiều chu kỳ. Trace CDP lưu thêm thời gian JS và layout theo phiên, chưa có đối chứng rendering đủ mẫu dùng cùng route và cùng mốc nghiệp vụ.

## Video và ảnh

| Luồng / môi trường | First frame (ms) | Seek (ms) | Buffering và dropped frame |
| --- | --- | --- | --- |
| Preview khảo sát READY ở localhost trước/sau bỏ probe | PM 2.129 → 1.763, Sup 7.062 → 1.028 | Chưa có mẫu seek đủ | PM 3 → 1 lần chờ, Sup 2 → 1. Sau sửa 0 dropped frame ở cả hai lượt |
| Video AI gốc qua UI localhost sau thay đổi preview | PM 1.211, Sup 1.302 | Click detection giữ cùng player và đúng trạng thái chọn. Chưa ghi được mốc seek hoàn tất | 1 lần chờ, 0 dropped frame mỗi vai trò trong lượt ngắn |
| Cùng video AI, kiểm Range và player qua localhost | PM 1.637, Sup 1.830 | Cả hai vị trí tua vượt timeout 8.000 ở lượt này | 4 lần chờ và 3 dropped frames mỗi vai trò |
| Cùng video AI, Ubuntu trực tiếp | PM 736, Sup 934 | PM 3.466 / 3.237, Sup vượt timeout | PM 1 lần chờ, 0 dropped frame. Sup 3 lần chờ, 2 dropped frames |
| Cùng video AI, Vercel | PM 3.230, Sup 1.761 | PM vượt timeout, Sup 1.525 / 2.473 | PM 1, Sup 2 lần chờ. 0 dropped frame trong lượt ngắn |

Preview khảo sát là tệp **159.917.009 byte**. Normal playback giảm **2 → 1 GET 206**, bỏ GET `Range: bytes=0-0` trước khi cấp nguồn cho player. Tệp AI **322.391.190 byte** trả `206`, `Content-Range: bytes 0-65535/322391190` và `video/mp4` khi kiểm cùng dải qua Ubuntu, localhost và Vercel. Luồng AI tiếp tục dùng video gốc để giữ đồng bộ timestamp và bounding box. Khả năng xem và tải video nguồn vẫn qua endpoint hiện có. So sánh cho thấy seek chậm cả khi đi trực tiếp Ubuntu. Phần ảnh hưởng của mạng, Storage, bitrate/GOP MP4 và decoder chưa được cô lập. Seek dưới 1 giây chưa đạt trên tệp đã đo.

## Mục còn thiếu và blocker

| Mục | Trạng thái và dữ liệu cần để nghiệm thu |
| --- | --- |
| A–E và median/p95 toàn Web | Đã có A–E cho Dự án và Đợt bay. Một số menu mới có hai mốc lần đầu/quay lại hoặc mốc danh mục. Cần nhiều lượt trên cùng mốc nghiệp vụ cho từng role, kèm mốc dữ liệu phụ hoàn tất. |
| Cold load 1–2 giây | Mẫu PM Dashboard và một số trường hợp Dự án/Đợt bay còn vượt. Dashboard PM chờ tổ hợp PLAN, Case, gói sửa chữa và deadline clocks, đọc theo scope dự án. API theo dự án và các TTFB trên 3 giây vẫn tác động đến kết quả. |
| GET trùng và nguồn phụ chặn dữ liệu chính | PLAN đạt 8 GET cho 8 dự án trong mẫu. Còn URL lặp ở cấp phiên, tái xác thực và các request AI bị hủy khi đổi màn. Các menu chỉ đo tới danh mục, các màn chi tiết và các flow ghi chưa đủ bằng chứng kết luận toàn Web. |
| Dự án chỉ định | GET danh sách qua Ubuntu trả 200 cho PM/Sup nhưng không tìm thấy `test dds2 sau refactor` trong scope. Contract, ID và kết quả 403/404 của lần nghiệm thu dự án này được lưu ở P-03. |
| RPT-09 | `POST /api/v1/projects/{projectId}/validation-runs` và `GET /api/v1/validation-runs/{runId}` hiện có. GET collection tại path dự án trả 405 `method_not_allowed`. Cần API danh sách được cấp quyền theo dự án, phân trang kèm run ID, trạng thái và phạm vi. |
| Căn cứ bảo trì | `GET /api/v1/files/{fileId}` trả metadata với trạng thái `VERIFIED` của lưu trữ. `GET /api/v1/projects/{projectId}/road-coverage` phân loại nguồn đã liên kết. Cần nguồn hợp lệ `MAINTENANCE_BASIS` để chọn theo dự án, với source ID, fileId/version, tên và phạm vi. |
| Mutation và quyền | Đã kiểm hồi quy unit/contract cho cache và các luồng hiện có. Playwright chặn mutation nghiệp vụ. Dữ liệu kiểm readback sau thao tác cần chạy trên fixture hoặc dự án được phép ghi. |

[Kết quả nghiệm thu Production và correlation ID](ROADGUARD-PRODUCTION-ACCEPTANCE.md) · [OpenAPI](docs/contracts/openapi.json)

## Kiểm chứng

- Typecheck, Vite production build `--mode ubuntu`, regression **212/212** và `git diff --check` trên mã `f4ec62d`. Vite cảnh báo một số chunk vượt 500 kB sau minification, gồm index 655 kB và MapLibre 1.053 kB.
- Trace ở `%TEMP%\roadguard-vercel-playwright\data-ready`. Các tệp chính gồm `baseline-local.jsonl`, `baseline-resume.jsonl`, `baseline-production.jsonl`, `projects-*-corrected.jsonl`, `stages-4394.jsonl`, `stages-final-4396.jsonl`, `office-data-ready-4396.jsonl`, `office-data-ready-supplement.jsonl`, `compare-survey-dashboard-439*.jsonl`, `project-cta-4396.jsonl`, `media-ui-native-4388.jsonl`, `media-final-local.jsonl` và `media-vercel.jsonl`.

## Vòng 2 — Dashboard, scheduler và dữ liệu menu

Baseline nguồn `f4ec62d`, báo cáo vòng trước `533a4d6`, nguồn cuối vòng này `8f24fb4`. Các lượt điều hướng sử dụng Chrome 1366×768 với tài khoản PM và Sup trên Backend Ubuntu, qua production build tại localhost. Vercel được đo riêng trên bản đang chạy. GET danh mục dự án trả 200 và 8 dự án mỗi vai trò, chưa thấy `test dds2 sau refactor`. Tất cả lượt Playwright chặn mutation nghiệp vụ.

| Commit | Thay đổi |
| --- | --- |
| `3acd605` | PM hiển thị độc lập PLAN, Case, gói sửa chữa, clocks và số khiếm khuyết AI chờ xử lý. |
| `9fff030` | Giới hạn GET nền, dùng chung query Case giữa Dashboard và Hộp thư, bắt đầu chuẩn bị module sớm hơn và giữ danh sách lượt AI ngắn hạn. |
| `65944d4` | Cập nhật hai fixture regression dịch vụ AI để chạy với QueryClient. |
| `8f24fb4` | Dùng chung query lúc chuẩn bị và mở màn cho đơn vị công tác, thông tin dự án và thành viên khi hover, dữ liệu kế hoạch/phạm vi gói sửa chữa và hình học báo cáo. |
| `962103a` | Đối chứng Range, seek và phát video AI gốc qua ba môi trường. |

### Dashboard

PM vẫn đọc danh mục trước khi gọi từng nguồn theo tám dự án. Trước vòng này, PLAN, Case, gói và clocks phải hoàn tất cùng nhau trước khi dữ liệu chính hiện ra. Vòng 2 tách từng query, mỗi vùng hiển thị khi nguồn tương ứng đã hoàn tất. Số AI giữ API `ai-mock-runs` và bộ lọc trạng thái `PENDING`. Trong ba trace Dashboard sau khi tách, GET danh mục hoàn tất ở 2,21–2,56 giây từ đầu navigation. Sau đó các nhóm theo dự án bắt đầu gần nhau. TTFB cao nhất của một GET PLAN là 5,22 giây và của `ai-mock-runs` là 5,26 giây. Warm-up PM bắt đầu từ layout, chuẩn bị một module trong lúc query đang được màn hiện tại quan sát, rồi mới cấp ngân sách GET nền. Sup tiếp tục đợi Dashboard vì nguồn đọc của màn Sup chạy ngoài QueryClient.

PM đo ba lượt F5 mỗi bản, cùng selector nghiệp vụ trên baseline `4396` và build trung gian `4398`. Đơn vị ms, median tính trên lượt trả kết quả. Selector clocks của lượt ghép cặp chưa khớp UI. Lượt audit với selector đã sửa trên `4400` ghi được **8.774 ms**.

| Mốc dữ liệu | `f4ec62d` median (min–max) | Build Dashboard vòng 2 median (min–max) |
| --- | ---: | ---: |
| PLAN | 11.380 (9.709–22.386) | 8.213 (7.977–11.516) |
| Case | 10.587 (9.794–11.380), 1 timeout | 9.241 (9.002–12.019) |
| Gói sửa chữa | 11.380 (9.797–22.386) | 9.241 (9.003–15.079) |
| AI | 11.887 (9.797–22.413) | 12.095 (10.767–16.625) |

Probe Sup bản cuối, mốc tổng quan có hoạt động, median **6.630 → 6.960 ms**, min–max **6.375–7.119 → 6.431–19.212 ms**, ba lượt mỗi bản. Đây là probe ít mẫu trong đợt điều tra chuyển Dashboard. Thời gian Sup vẫn biến động. Các mẫu chưa đạt mục tiêu Dashboard 1–2 giây. Timeout Dashboard PM là 30 giây.

### Scheduler và GET lặp

| Giới hạn GET nền | PM | Sup |
| --- | --- | --- |
| 2 | 15/15 trong 60,707 s | 16/16 trong 55,579 s |
| 3 | 15/15 trong 52,564 s | 16/16 trong 46,662 s |
| 4 | 14/15 trong 70 s, thiếu dấu Thực nghiệm | 15/16 trong 70 s, thiếu dấu Đợt bay |
| 3, bản cuối | 15/15 trong 49,770 s | 16/16 trong 50,900 s |

Pilot có một lượt mỗi cấu hình và vai trò. Chọn 3 vì hoàn tất đủ lượt ở cả hai vai trò và nhanh hơn 2 trong pilot. Ở cấu hình 4, trace có `ERR_ABORTED` trên GET `/survey-tasks/{taskId}/datasets?limit=50` của PM và `/projects/{projectId}/survey-tasks?limit=100` của Sup. Chưa xác định được request bị hủy trước hay tại thời điểm harness đóng phiên sau timeout. Baseline PM thiếu dấu Gói sửa chữa, Lưu trữ, Nhân sự và Tài khoản trong 65 giây. Baseline ghi một GET hạng mục bị hủy thuộc Gói sửa chữa. Ba mục còn lại nằm cuối hàng đợi sau Nhật ký ở mốc 61,18 giây, và trace baseline thiếu dấu lỗi để xác định từng mục chưa tới lượt hay lỗi khi chạy. Cả bốn có dấu hoàn tất trên bản cuối. Sup gần ngang 51,40 giây. Các dấu ghi thời điểm hàm chuẩn bị resolve. Độ sẵn sàng của màn được đo riêng từ UI. Query đang chạy có thể được màn quan sát tiếp nhận với cùng key và scope. Video hoặc thao tác ghi vẫn nhường ngân sách bằng cơ chế hủy/hoãn tải nền. Hiệu suất upload trong lúc scheduler chạy chưa đo qua thao tác ghi thật.

- Trace rời và quay lại Dashboard PM ghi **10 → 8 GET** `ai-mock-runs` cho cùng tám URL, **2 → 0** request bị hủy rồi gọi lại. Cache 15 giây theo phiên và dự án cho danh sách lượt AI trong đường đọc Dashboard.
- Pha Dashboard và tải trước bản cuối ghi **136 GET PM / 117 Sup**. Trong mỗi trace có **0 URL GET trùng đồng thời**, **0 lượt hủy rồi gọi lại**. Sau khi request trước kết thúc vẫn có **12 PM / 13 Sup** lượt lặp cùng URL, trong đó **1 PM / 3 Sup** cách nhau ít nhất 30 giây. `project-catalog` có hiệu lực 30 giây, khớp khoảng cách của hai GET `/projects?limit=100` lặp. `/members` cùng bộ lọc lặp ở năm dự án mỗi vai trò sau khoảng 14–17 giây. Đường đọc phạm vi gói gọi `fetchProjectMembers` trực tiếp, còn Nhân sự dùng `projectMembersQuery`. Các lượt lặp ngắn ở `/road-coverage`, `/repair-packages`, `/items`, `/notifications` và `/work-package` cần tiếp tục đối chiếu caller trước khi chia sẻ cache. Lượt Sup đọc lại lịch và summary diễn ra sau ít nhất 30 giây.
- Heap JS lúc hoàn tất scheduler khoảng **13,0 MB PM / 12,6 MB Sup**. Đỉnh quan sát tại các mốc điều hướng khoảng **23,5 / 26,9 MB**. Các số này là snapshot rời rạc. Chưa đo đỉnh liên tục, bộ nhớ native hay chênh lệch bộ nhớ dưới cùng tải ở hai SHA.

### Mốc nghiệp vụ sau khi hoàn tất lượt chuẩn bị

Mỗi ô là một lượt mở trong phiên đã thấy tất cả dấu scheduler trên `4400`. Số tính đến dữ liệu ghi trong cột giữa, đơn vị ms. Các chi tiết chỉ tải theo đối tượng nằm ngoài mốc của danh sách. Kết quả này không đủ mẫu để báo p95.

| Menu | Mốc đã quan sát | PM | Sup |
| --- | --- | ---: | ---: |
| Dự án | Hàng dự án và tim tuyến/địa bàn đã đọc | 9.554 | Timeout 12 s, còn đang tải |
| Đợt bay | Ngày có hồ sơ trên lịch | 80 | 114 |
| Hộp thư | Số Case thật theo phạm vi | 114 | 104 |
| Gói sửa chữa | Hàng gói, hết tải kế hoạch/phạm vi nghĩa vụ | 125 | 104 |
| Nghiệm thu | Hạng mục theo gói | 72 | 89 |
| FIELD | Hàng nhiệm vụ | 83 | 159 |
| Điều phối nhanh | Số hồ sơ theo quyền, kiểm trạng thái đọc chính sách | 2.959 | 120 |
| Ngoại tuyến | Danh sách thiết bị theo dự án mặc định | 84 | 23 |
| KPI và báo cáo | Tổng quan dự án và danh mục tuyến | 303 | 216 |
| Thực nghiệm | Danh sách dataset của dự án mặc định | 57 | 44 |
| Nhật ký | Trang sự kiện hoặc trạng thái lọc rỗng | 45 | 67 |
| Lưu trữ và phong tỏa | Thẻ hồ sơ và trạng thái | 59 | 71 |
| Nhân sự | Hàng nhân sự | 1.839 | 102 |
| Drone | Hàng thiết bị | — | 49 |
| Thông báo | Hàng thông báo hoặc trạng thái rỗng | 63 | 105 |
| Tài khoản | Hồ sơ và đơn vị công tác, lượt đo riêng khi cache còn tươi | 52 | 62 |

Dự án vẫn có nguồn tim tuyến và địa bàn đọc lúc mở danh sách. Hàm `warmOfficeMenu` của màn này chuẩn bị danh mục. Mốc chi tiết Dự án tới tiêu đề là **3.365 ms PM / 6.440 ms Sup**. Chưa xác nhận cùng lúc bản đồ, hồ sơ bảo hành và dữ liệu đầy đủ của thành viên. Gói sửa chữa mở tới danh sách hạng mục trong **133 / 86 ms**. Lượt kiểm riêng hồ sơ nhận chuyển ghi **4.756 / 4.775 ms** từ khi mở hồ sơ tới lúc có bản nộp và số đo. GET `history`, `source-tasks/{taskId}/history` và `source-tasks/{taskId}/submissions/{submissionId}` đều trả 200 cho hai vai trò. Ở KPI, Nhật ký, Ngoại tuyến và Thực nghiệm, các màn con theo lựa chọn dự án, điều kiện lọc và đối tượng cụ thể còn cần kiểm riêng theo nghiệp vụ.

### Mở menu trước khi lượt chuẩn bị hoàn tất

Mốc 0 bắt đầu điều hướng sau khi xác thực. Mốc 2/5/10 bắt đầu sau khi tải lại Dashboard trong phiên đã xác thực và chờ tương ứng 2/5/10 giây tính từ `DOMContentLoaded`. Thời gian trong ô tính từ lúc điều hướng, đơn vị ms. Mỗi mốc có một lượt. `T` là timeout 12 giây. Mốc Gói ở bảng này mới đo tới hàng gói, Báo cáo tới summary, và Thực nghiệm tới danh sách dataset. Mốc sau chuẩn bị ở bảng trên dùng thêm kiểm tra trạng thái tải đối với những màn có nhiều nguồn dữ liệu.

| Menu | PM 0 / 2 / 5 / 10 | Sup 0 / 2 / 5 / 10 |
| --- | --- | --- |
| Dự án | 9.059 / 8.061 / 8.514 / 8.034 | 10.542 / T / T / 9.597 |
| Đợt bay | 4.448 / 3.422 / 3.951 / 4.450 | 5.438 / 5.414 / T / T |
| Hộp thư | 3.946 / 4.433 / 3.428 / 397 | 4.450 / 3.412 / 4.417 / 3.935 |
| Gói sửa chữa | 10.128 / 9.076 / 11.092 / 11.147 | 10.704 / 9.654 / 9.599 / 8.575 |
| Nghiệm thu | 8.500 / 6.984 / T / 7.995 | 9.009 / 7.990 / 7.541 / 8.015 |
| FIELD | 2.962 / 2.417 / 3.428 / 3.924 | 2.922 / 2.426 / 2.429 / 2.460 |
| Điều phối nhanh | 4.960 / 3.951 / 3.960 / 3.466 | 3.931 / 2.456 / 3.454 / 2.912 |
| Ngoại tuyến | 2.430 / 2.414 / 1.877 / 1.406 | 2.444 / 1.427 / 1.413 / 2.415 |
| KPI và báo cáo | 2.476 / 2.979 / T / 1.935 | 2.446 / 1.445 / 1.917 / 1.440 |
| Thực nghiệm | 3.924 / 2.435 / 3.453 / 2.933 | 3.436 / 2.927 / 2.422 / 2.410 |
| Nhật ký | 2.418 / 1.906 / 2.400 / 1.901 | 2.423 / 1.444 / 1.910 / 1.962 |
| Lưu trữ và phong tỏa | 3.930 / 2.402 / 2.928 / 4.476 | 2.903 / 2.384 / 2.392 / 2.457 |
| Nhân sự | 4.447 / 3.451 / 3.927 / 3.427 | 1.888 / 1.397 / 1.889 / 1.405 |
| Drone | — | 1.406 / 1.394 / 1.891 / 1.912 |
| Thông báo | 1.453 / 381 / 387 / 402 | 901 / 383 / 378 / 366 |
| Tài khoản | 2.951 / 1.909 / 3.439 / 2.392 | 3.442 / 2.392 / 2.382 / 7.014 |

Lượt riêng của Tài khoản đo cùng mốc hồ sơ và đơn vị công tác. Localhost cold / fresh / stale / F5 ghi **2.951 / 52 / 39 / 4.332 ms PM** và **3.455 / 62 / 43 / 4.068 ms Sup**. Khi stale, giao diện hiện dữ liệu đã đọc và refetch hồ sơ/đơn vị công tác. Vercel cold / fresh / F5 ghi **2.434 / 1.348 / 3.215 ms PM** và **2.400 / 1.854 / 4.123 ms Sup** trên bản đang chạy. F5 trên localhost ở các mốc danh sách ghi **3.579 / 4.057 ms** Nhật ký, **2.736 / 2.645 ms** Thông báo, **3.000 / 3.590 ms** Ngoại tuyến, **5.046 / 5.596 ms** Điều phối, **3.834 / 4.929 ms** Báo cáo và **timeout / 11.808 ms** Gói sửa chữa, theo thứ tự PM/Sup. Sweep Sup bị gián đoạn ở một lần chờ phản hồi login 20 giây. Các mục còn lại được chạy lại trong phiên mới.

Đối chứng cold Hộp thư và Gói sửa chữa tại mốc 0 chạy xen kẽ hai build, ba lượt mỗi vai trò trên cùng Backend Ubuntu. Bảng ghi median, min–max và timeout. Mốc Gói chỉ xác nhận danh sách, trước các GET bổ sung cho kế hoạch và phạm vi.

| Màn | `f4ec62d` median (min–max), ms | `8f24fb4` median (min–max), ms |
| --- | ---: | ---: |
| Hộp thư PM | 4.481 (3.471–5.977) | 3.961 (3.437–4.031) |
| Hộp thư Sup | 3.976 (3.471–4.977) | 3.938 (3.425–3.994) |
| Gói sửa chữa PM | 8.596 (8.073–9.163) | 8.638 (8.079–10.614) |
| Gói sửa chữa Sup | 8.608 (8.097–9.629) | 8.572 (8.560–8.583), 1 timeout |

### Kiểm chứng và phạm vi nghiệm thu

- Trên source `8f24fb4`, `npx tsc -b`, `npx vite build --mode ubuntu` và `node --test tests/*.test.mjs` qua, **212/212** regression. Build còn cảnh báo chunk vượt 500 kB. `git diff --check f4ec62d..HEAD` sạch.
- Chưa nghiệm thu 1–2 giây cho Dashboard và cold load toàn Web, 200 ms cho mọi menu đã chuẩn bị, 0 GET lặp không cần thiết và 1 giây cho seek video AI. Các mục cần quyền hoặc API bổ sung từ vòng trước vẫn được theo dõi ở phần blocker.
- Trace cục bộ `%TEMP%\roadguard-r2-*.jsonl`. Nhóm chính gồm `dashboard-matched-before`, `dashboard-after`, `churn`, `concurrency`, `final-audit`, `menu-priority`, `other-cold`, `other-cold-resume`, `retention-profile`, `profile`, `cold-paired` và `detail-verified`. Harness trong `%TEMP%\roadguard-vercel-playwright\data-ready\round2-*.cjs`.

## Vòng 2 — Video AI gốc

Đo cùng bản nộp Kênh Đông, fileId `4a8b5415-4eac-440c-ba41-2dbe1cc7733a`, bằng video HTML5 độc lập và phiên đã xác thực. Tệp có 322.391.190 byte, thời lượng 191,566 giây, H.264 `avc1` 1920×1080, bitrate trung bình toàn tệp khoảng 13,46 Mb/s. Box `moov` tại offset 20 đứng trước `mdat`, xác nhận MP4 fast-start. Khoảng giữa keyframe từ 1,210 đến 1,293 giây. Hai Range 1 MiB đầu và cuối tệp mỗi vai trò trả 206 qua cả ba môi trường. Mốc hiện khung sử dụng `requestVideoFrameCallback` tại khoảng 95,78 và 172,41 giây với sai số 0,1 giây.

| Môi trường | TTFB Range min–max | Throughput Range min–max | First frame PM / Sup | Seek đến sự kiện seeked | Seek đến khung hiện trên màn |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ubuntu trực tiếp | 202–704 ms | 1,3–10,5 Mb/s | 7.992 / 915 ms | 3.455–4.233 ms, 2 timeout | 3.194–3.928 ms, 2 timeout |
| Localhost qua Ubuntu | 796–1.238 ms | 1,4–10,7 Mb/s | 1.877 / 2.598 ms | 2.180–4.383 ms, 1 timeout | 2.053–3.947 ms, 1 timeout |
| Vercel | 227–237 ms | 6,9–9,3 Mb/s | 1.365 / 1.107 ms | 1.640–3.649 ms | 1.554–3.517 ms |

Timeout seek là 10 giây ở lượt này. Throughput tính từ byte đầu đến hết Range, mỗi môi trường có 4 mẫu. Trong lượt phát tự nhiên Sup, quan sát thêm 20 giây sau khung đầu, playhead tiến 1,93 giây qua Ubuntu, 0,73 giây qua localhost và 1,98 giây qua Vercel. Cả ba ghi 4 lần chờ, tổng thời gian chờ tính từ lúc play lần lượt 19,55 / 21,26 / 23,29 giây và 3 / 3 / 2 dropped frames. Đây là một lượt mỗi môi trường. Mạng, Storage và decoder chưa được đo độc lập.

Median trên các lần seek trả kết quả, theo thứ tự Ubuntu / localhost / Vercel, là **3.844 / 2.378 / 2.749 ms** đến `seeked` và **3.561 / 2.241 / 2.676 ms** tới khung đã trình bày. Cỡ mẫu lần lượt 2 / 3 / 4, chưa đủ cho p95.

`MissionViewport.tsx` dùng player native, kiểm buffer trước khi tiếp tục phát sau seek và đồng bộ bounding box với khung đã trình bày. Probe bằng video native vẫn tái hiện thời gian tua và buffering. Dữ liệu chưa chứng minh bản preview khảo sát có cùng PTS, frame và bounding box với video AI gốc. Luồng AI tiếp tục dùng video gốc và Range streaming. Mục tiêu seek dưới 1 giây chưa đạt.

Đề xuất cho Backend/Storage là đo throughput từng Range trên cùng file theo offset, đối chiếu tốc độ đọc object và thời gian truyền từ server. Nếu cung cấp rendition cho thẩm định, cần ràng buộc tới file/version nguồn, chứng minh ánh xạ PTS/frame và bounding box, sau đó đo lại với bitrate phù hợp và GOP ngắn hơn. Vẫn cần đo decoder riêng để định lượng phần đóng góp của giải mã.

Trace cục bộ gồm `%TEMP%\roadguard-r2-video.jsonl` và `%TEMP%\roadguard-r2-video-continuous.jsonl`.
