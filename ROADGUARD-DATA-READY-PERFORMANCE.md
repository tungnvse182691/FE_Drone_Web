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

## Vòng 3 — FE Web

Baseline `e8ed71b`. Source sau sửa `59fcca6`. Đối chứng dùng hai production build tại localhost, cùng Backend Ubuntu, Chrome 1366×768 và cùng tài khoản theo từng vai trò. Playwright chặn thao tác ghi nghiệp vụ và cho phép các thao tác WebSession. Request interception của Playwright tắt HTTP cache trong các lượt này. Các số reload đo đường đọc dữ liệu sau khi RAM cache mất, trong điều kiện trình duyệt đó.

| Commit | Thay đổi |
| --- | --- |
| `85bf060` | Đọc song song tổng quan và dữ liệu thực tế của danh sách dự án. PM Dashboard tải kết quả lượt AI đầu tiên song song với danh mục khiếm khuyết cùng dự án. Gói sửa chữa dùng chung query thành viên theo epoch, tài khoản, vai trò, dự án và `includeHistory=false`. |
| `023662d` | Hộp thư và chi tiết ảnh chỉ tải MapLibre khi cần hiển thị bản đồ. Thẩm định AI chỉ tải khi mở GIS. Báo cáo tải khi vùng bản đồ render. Chuyển modal hồ sơ, trang thư mời và trang đổi mật khẩu bắt buộc sang module tải theo nhu cầu. |
| `59fcca6` | Tái sử dụng danh sách marker timeline AI qua các lần cập nhật thời điểm phát khi phát hiện và trạng thái chọn giữ nguyên. Player tiếp tục dùng video nguồn, native Range, timestamp và bounding box hiện tại. |

### Cache, quyền và đường đọc

Spec 17_10 mô tả GET cache theo quyền và yêu cầu đọc lại dữ liệu sau lệnh ghi. AGENTS.md và phần kiến trúc WebSession chưa có quy định cho phép lưu response nghiệp vụ qua reload. TanStack Query tiếp tục dùng RAM, với `gcTime` 10 phút sau khi query không còn được quan sát và `staleTime` theo tài nguyên. F5 xác thực lại và đọc dữ liệu mới. Không có cache nghiệp vụ để hydrate. Nhật ký lệnh hiện có giữ luồng đối soát riêng. [Kiến trúc và xác thực Web](docs/specs/17_10/01_Web-Architecture-and-Auth.md)

Dashboard giữ nguyên PLAN, Case, repair packages, clocks và nguồn `ai-mock-runs`. Tóm tắt dự án tiếp tục dùng API tổng hợp `/projects/overviews`. Các lượt đọc dữ liệu tim tuyến, hồ sơ và địa bàn phụ thuộc ID dự án từ danh mục. Đợt bay dùng query PLAN đã chia sẻ ở vòng trước. Báo cáo chạy song song summary và hình học sau khi có phạm vi dự án. Dashboard và Gói sửa chữa có cách phân trang và tiêu chí đọc gói khác nhau. Fast Track có dữ liệu theo quyền và chính sách theo phạm vi. Các nguồn này giữ contract tương ứng. Scheduler giữ ngân sách ba GET nền, cơ chế ưu tiên màn đang mở, video và thao tác ghi. Không có chính sách tải media hàng loạt.

Regression kiểm cache key khác nhau theo tài khoản, vai trò và auth epoch, dữ liệu của phiên cũ hoàn thành sau khi đổi phiên, quyền bị từ chối, stale refetch và invalidation sau lệnh có readback. Các test lệnh ghi kiểm ETag yếu khi đọc, If-Match mạnh, 412, phiên bản đã xem, idempotency và retry đọc lại receipt. Playwright xác nhận PM/Sup reload Báo cáo trong phiên đã xác thực, logout về trang đăng nhập và route bảo vệ chuyển hướng về đăng nhập. Cả hai phiên quan sát **0 IndexedDB databases**. Probe đầu đọc session ngay lúc redirect và nhận 200. Probe tiếp theo đợi POST logout hoàn tất với HTTP 204, sau đó GET session trả 401. Trong cùng browser context, Sup đăng nhập, đọc được Hộp thư với các GET mới trả 200 và bị chuyển khỏi route PM khi mở trực tiếp.

### Dashboard và điều hướng

Hai lượt mỗi vai trò và build, xen kẽ bản trước/sau. Một lượt PM bản sau hết 18 s khi chờ điều hướng sau đăng nhập. Bảng ghi median của lượt có kết quả, kèm min–max nếu có hai kết quả. `T` là số lượt hết thời gian chờ ở mốc đó. Đơn vị ms. Đăng nhập đo từ navigation của tài liệu đăng nhập tới dữ liệu Dashboard sau chuyển route. F5 đo từ navigation của tài liệu mới. Mốc PM đợi bốn thẻ có số liệu PLAN, AI, Case và gói. Mốc Sup đợi số hạng mục và một hàng hoạt động. Các nguồn khác trên Dashboard nằm ngoài mốc này.

| Mốc | PM trước | PM sau | Sup trước | Sup sau |
| --- | ---: | ---: | ---: | ---: |
| Dashboard sau đăng nhập | 18.000 (13.625–22.374) | 22.288, 1 T đăng nhập | 12.780 (11.692–13.867) | 11.940 (10.616–13.263) |
| Dashboard F5 | 10.334, 1 T ở PLAN | 10.813 | 12.548, 1 T | 6.991 (6.955–7.027) |
| Gói sửa chữa lần đầu | 11.639 (8.905–14.373) | 10.022 | 11.838 (11.171–12.504) | 9.566 (9.321–9.810) |
| Đợt bay lần đầu | 1.556 (47–3.065) | 3.071 | 3.613 (3.565–3.661) | 3.588 (3.580–3.595) |
| Đợt bay reload | 6.103 (5.700–6.506) | 5.962 | 5.741 (5.715–5.767) | 6.051, 1 T |
| Điều phối nhanh lần đầu | 3.957 (3.384–4.530) | 2.934 | 1.448 (393–2.503) | 1.155 (239–2.070) |
| Báo cáo lần đầu | 3.364 (2.702–4.026) | 3.451 | 4.239 (3.956–4.521) | 3.727 (3.485–3.969) |
| Danh sách Dự án lần đầu | 8.636 (8.548–8.723) | 7.684 | 12.321, 1 T | 15.474, 1 T |
| Mở panel bảo hành trong chi tiết dự án | 4.079, 1 T | 3.484 | 3.777 (3.476–4.077) | 3.285 (3.004–3.566) |

Mốc Gói dùng hàng gói và kiểm trạng thái đọc phạm vi, Đợt bay dùng ngày có kế hoạch/nhiệm vụ, Điều phối dùng số hồ sơ và trạng thái đọc chính sách. Báo cáo dùng summary và kiểm trạng thái đọc danh mục tuyến. Dự án kiểm hàng dữ liệu và trạng thái đọc tim tuyến/địa bàn. Mốc chi tiết mới xác nhận panel bảo hành đã mở, chưa bao gồm toàn bộ nội dung hồ sơ, thành viên và bản đồ. Các mốc lần đầu bắt đầu sau khi đo Dashboard nên một số nguồn đã có thể được chuẩn bị. Lượt quay lại dùng cùng phiên và đi lần nữa qua chuỗi menu, không đồng nhất với lượt đã hoàn tất warm-up.

| Mốc khi quay lại | PM trước | PM sau | Sup trước | Sup sau |
| --- | ---: | ---: | ---: | ---: |
| Hộp thư | 70 (34–106) | 268 | 266 (231–301) | 222 (218–226) |
| Gói sửa chữa | 153 (50–256) | 216 | 239 (193–285) | 197 (172–222) |
| Đợt bay | 92 (26–158) | 155 | 188 (170–206) | 203 (199–207) |
| Điều phối nhanh | 144 (40–248) | 272 | 227 (128–325) | 239 (237–241) |
| Báo cáo | 589 (416–762) | 880 | 697 (617–776) | 785 (704–865) |
| Danh sách Dự án | 230 (226–234) | 170 | 194 (159–228) | 4.673 (193–9.152) |

Qua sáu menu, GET phát sinh trong cửa sổ lượt đầu ghi **105–114 → 109** ở PM và **125–130 → 124–127** ở Sup. GET thành viên ghi sáu lượt mỗi phiên ở cả hai build. Lượt quay lại ghi **12–15 → 6** ở PM và **9–14 → 13–58** ở Sup. Các cửa sổ có thời lượng khác nhau và có thể bao gồm warm-up hoặc refetch. Regression mới xác nhận đường đọc phạm vi gói sử dụng đúng query key thành viên.

Trong lượt PM riêng trên Đợt bay, bản trước mở lần đầu trong **3.398 ms**, quay lại khi còn tươi **86 ms** và khi stale **109 ms**. Bản sau lần lượt **2.867 / 137 / 73 ms**. Cả hai dùng RAM với **0 GET** PLAN/nhiệm vụ trong cửa sổ quay lại còn tươi, sau mốc stale đều đọc nền **16 GET 200**, không hủy request trong cửa sổ đo. Trace Dashboard riêng chưa thu được cặp `/ai-mock-runs/{id}/result` và `/defects` để định lượng mức chồng lấp runtime.

### Bundle, main thread và bộ nhớ

| Tài nguyên build | Trước | Sau |
| --- | ---: | ---: |
| JavaScript index | 655,57 kB | 524,30 kB |
| JavaScript index gzip | 198,90 kB | 166,14 kB |
| CSS index | 226,30 kB | 143,97 kB |
| CSS MapLibre | trong CSS index | 83,15 kB, tải cùng bản đồ |
| JavaScript MapLibre | khoảng 1.053 kB | 1.055,42 kB, tải khi dùng |
| Worker MapLibre | theo cơ chế cũ của bundle | 510,62 kB, tải cùng vùng bản đồ cần worker |

Playwright trên source cuối xác nhận Hộp thư có dữ liệu trước khi tải MapLibre. Mở vị trí trong hồ sơ Hộp thư và mở Báo cáo có canvas cho cả hai vai trò. Profile tải module khi mở hộp thoại. F5 Dashboard ghi tổng ScriptDuration CDP **69–114 → 99 ms** PM và **54–72 → 30–62 ms** Sup. LayoutDuration **74–301 → 216 ms** PM và **178–202 → 56–190 ms** Sup. Các chỉ số CDP này tích lũy từ lúc bật đo và không tách riêng parse. Long tasks quan sát trên tài liệu sau F5 gồm **0–1 → 1** PM và **1 → 0–1** Sup. Tổng độ dài long task cao nhất quan sát theo vai trò là **88 → 99 ms** PM và **90 → 94 ms** Sup.

Một Chrome trace riêng trên bản trước ghi 42 lần compile, 235 ms layout, 22 ms paint và hai RunTask 83–92 ms. Bản sau ghi 30 lần compile, 279 ms layout, 33 ms paint và ba RunTask 57–89 ms. Đây là một trace mỗi build, không đủ để kết luận parse hoặc render nhanh hơn.

Heap JS lấy mẫu ở mốc Dashboard trong phiên đăng nhập **8,20–8,44 → 8,53 MB** PM và **7,48–7,82 → 7,34–7,86 MB** Sup. Các snapshot sau F5 dao động **8,16–11,68 → 8,39 MB** PM và **10,48–11,35 → 11,38–12,18 MB** Sup. `navigator.storage.estimate().usage` ghi 0 byte trong các phiên đo. Đỉnh heap liên tục và bộ nhớ native của trình duyệt nằm ngoài phạm vi snapshot.

### Video AI

Dùng file AI thật 322.391.190 byte của Kênh Đông đã đo ở vòng 2, sau khi tài khoản Ubuntu kiểm thử chưa thấy dự án `test dds2 sau refactor` trong danh mục. Mỗi vai trò/build có một lượt 15 giây. Khung đầu đo từ lệnh phát đến callback trình bày khung. Mọi lượt nhận HTTP 206 cho video nguồn, không có seek tự phát trong cửa sổ phát. Cả bốn lượt mở được canvas GIS và quay về video qua nút **Không ảnh**.

| Chỉ số | PM trước | PM sau | Sup trước | Sup sau |
| --- | ---: | ---: | ---: | ---: |
| Khung đầu, ms | 1.306 | 2.660 | 1.421 | 1.263 |
| Số lần chờ | 10 | 10 | 9 | 9 |
| Thời gian chờ, ms | 10.342 | 10.650 | 6.629 | 7.251 |
| Playhead sau 15 giây, s | 4,658 | 4,343 | 8,350 | 7,740 |
| Dropped frames | 26 | 19 | 24 | 22 |

Chọn cùng phát hiện `DET-B7AC31` giữ nguyên element video ở cả bốn lượt nhưng không ghi nhận một sự kiện seek. Probe này xác nhận element ổn định, chưa xác nhận thời gian tua đến khung phát hiện. Các lượt trước qua player độc lập đã tái hiện buffering, với throughput Range 1,3–10,7 Mb/s trên cả ba môi trường so với bitrate nguồn 13,46 Mb/s. Kết quả nhất quán với hạn chế cấp dữ liệu đến player. Phần đóng góp riêng của mạng, Storage và decoder chưa được cô lập. Chưa có bằng chứng rằng preview khảo sát tương ứng timestamp, frame và bounding box của video AI.

Probe PM bấm thanh timeline ở cùng vị trí trên hai build, đặt playhead **95,621 s** và giữ nguyên URL nguồn. Bản trước trình bày khung **95,596 s** sau **2.087 ms**. Bản sau chưa nhận callback của khung trong **15 s**. Hai lượt thiếu mẫu `seeked` để đối chiếu. Chưa nghiệm thu seek dưới 1 giây.

### Kiểm chứng và phạm vi nghiệm thu

- `npx tsc -b`, `npx vite build --mode ubuntu` và `node --test tests/*.test.mjs` qua trên `59fcca6`, **213/213** regression. Build còn cảnh báo chunk trên 500 kB. `git diff --check e8ed71b..HEAD` sạch khi kiểm source. Lượt kiểm lại sau khi thêm báo cáo dùng `git diff --check` và chỉ thay đổi tài liệu.
- Các mục tiêu Dashboard/cold load 1–2 giây, mọi menu đã warm-up dưới 200 ms và loại hết GET dư thừa còn thiếu bằng chứng. Có mốc chậm hơn sau sửa và timeout. Hai lượt mỗi vai trò/build chưa đủ để báo p95. Mốc nghiệp vụ ngoài bảng vẫn dùng kết quả Round 1/2 theo phạm vi ghi ở từng mục.
- Round 3 chưa có bản chạy trên Vercel để đo trước/sau. Số Vercel ở những mục trên là kết quả lịch sử Round 1/2. Các lần ghi Production, đổi quyền thật và ảnh hưởng của warm-up lên upload chưa kiểm bằng Playwright. Cache isolation, 403 và luồng ghi đã được kiểm trong regression.
- Trace ở `%TEMP%\roadguard-r3-final-paired.jsonl`, `%TEMP%\roadguard-r3-dashboard-stale.jsonl`, `%TEMP%\roadguard-r3-smoke.jsonl`, `%TEMP%\roadguard-r3-session.jsonl`, `%TEMP%\roadguard-r3-video-pair-corrected.jsonl` và `%TEMP%\roadguard-r3-seek.jsonl`. Harness ở `%TEMP%\roadguard-vercel-playwright\data-ready`.

## Triển khai hiệu năng cuối cùng

Đối chứng Round 2 `e8ed71b` với bản cuối dựa trên `155f03a`, trên hai bản build local dùng cùng Backend Ubuntu và cùng tài khoản PM/Sup. Playwright dùng Chrome, chặn thao tác ghi nghiệp vụ, giữ request xác thực WebSession. Request interception của Playwright tắt HTTP cache của trình duyệt. Cache TanStack Query vẫn hoạt động trong mỗi tài liệu và được tạo lại sau F5. Thời gian theo mili giây, trừ chỗ có ghi đơn vị khác.

### Adaptive Prefetch

- Bộ điều phối giữ tối đa ba GET nền đang thực hiện. Khi màn hiện tại đọc dữ liệu hoặc có thao tác ghi, lượt nền đã chạy có thể hoàn tất và GET nền mới chờ ngân sách. Các PUT trực tiếp lên kho tệp của hồ sơ bàn giao và tài liệu độ phủ dùng cùng điều kiện chờ.
- Hover và focus đưa menu lên đầu hàng chờ. Query mới dùng chung key theo phiên, tài khoản, vai trò và phạm vi hiện có. TanStack Query dùng lại request đang chạy và dữ liệu còn tươi. Thời gian giữ query không còn observer là 10 phút. GET bị hoãn kiểm lại phiên trước khi gửi.
- Khi phát hoặc tua video, tải nền đang chạy có thể bị hủy nếu query do prefetch sở hữu và màn hiện tại chưa dùng. Lịch tiếp tục khi video không còn phát hoặc tua. Player native, HTTP Range, định danh nguồn video và dữ liệu phát hiện tiếp tục theo luồng hiện có.
- Regression mô phỏng đổi route, thao tác ghi, GET màn hiện tại, query còn tươi và trạng thái tua khi video đang dừng. Regression phiên giữ kiểm tra cache isolation và dữ liệu về sau khi đổi phiên.

### Cách tính thời gian menu

Mốc prefetch là dấu thời gian bộ điều phối hoàn tất phần việc của menu. Mốc UI là dữ liệu đã xuất hiện trong màn. Danh sách dự án cần tim tuyến và địa bàn, gói sửa chữa cần danh sách và trạng thái đọc phạm vi, Hộp thư cần tổng hồ sơ, Báo cáo cần nội dung tổng quan và trạng thái đọc danh mục tuyến. Tại màn Dự án, prefetch chỉ đọc danh mục. Lượt mở đầu vẫn phát sinh GET hồ sơ, tim tuyến, địa bàn, PM chính và số gói theo dữ liệu từng dự án.

| Mốc toàn menu | PM Round 2 | PM bản cuối | Sup Round 2 | Sup bản cuối |
| --- | ---: | ---: | ---: | ---: |
| Dấu prefetch hoàn tất ở giây cuối | 15/15 · 51,07 s | 15/15 · 58,72 s | 16/16 · 46,06 s | 16/16 · 59,65 s |
| Lượt mở đầu có dữ liệu dưới 200 ms | 10/14 | 11/14 | 14/15 | 14/15 |
| Quay lại có dữ liệu dưới 200 ms | 14/14 | 14/14 | 14/15 | 15/15 |
| F5, median (min–max) | 4.906 (2.206–10.685) | 5.254 (3.466–10.590) | 4.685 (2.122–11.225) | 4.511 (1.934–10.440) |
| Lượt mở đầu danh sách dự án | 8.546 | 7.996 | timeout 12 s | 11.524 |
| Quay lại danh sách dự án | 78 | 191 | 9.975 | 35 |

Mỗi ô là một lượt quét theo vai trò và build. Mẫu số UI tạm loại Profile khỏi bảng vì selector ban đầu tìm input bên trong label, trong khi input là phần tử cùng cấp. Timeout danh sách Dự án Sup ở Round 2 vẫn tính trong mẫu số lượt đầu. Dấu prefetch cuối của bản mới đến muộn hơn **7,64 s PM** và **13,59 s Sup** trong lượt quét này. Giới hạn ưu tiên màn hiện tại làm hẹp thời gian cấp GET nền. Thời gian prefetch và kết quả tương tác cần được đọc cùng nhau.

Trace từ lúc đăng nhập đến hết lượt quay lại ghi **63 → 83** GET hủy ở PM và **5 → 16** ở Sup. Tổng này gồm điều hướng và F5 ban đầu. Các đường đọc hủy nhiều nhất ở PM là cases, repair-packages và clocks. GET cùng URL trong vòng hai giây sau một hủy ở PM là **33 → 55**, ở Sup là **4 → 15**. Cùng URL có thể là đọc lại theo màn, thay observer hoặc GET bị hủy lúc đổi tài liệu. Trace này chưa tách được từng chủ sở hữu request và chưa xác nhận mục tiêu hết GET gọi lại dư. Regression xác nhận phần scheduler không hủy GET đã gửi khi đổi route hoặc bắt đầu ghi.

### Video AI và kiểm tra phiên

Cặp seek cùng video AI Kênh Đông 322.391.190 byte trên timeline PM đặt cùng playhead **95,621 s**. Khung **95,5955 s** được trình bày sau **1.912 ms Round 2** và **1.810 ms bản cuối**, cùng URL nguồn. Probe ghi khung qua `requestVideoFrameCallback`. Cả hai lượt thiếu sự kiện `seeked` để định lượng mốc đó. Lượt kiểm lại Round 2 và Round 3 ngay trước đó ghi **2.380 ms** và **3.987 ms**. Mẫu Round 3 trước đó chờ 15 giây chưa có khung. Sai khác giữa các lần chạy trên cùng video cho thấy cần giữ timeout trong kết quả. Mục tiêu seek dưới một giây chưa đạt.

Native Range đã đo trước đó ở **1,3–10,7 Mb/s**, dưới bitrate nguồn **13,46 Mb/s**. Các tỷ lệ này giải thích khả năng bộ đệm cạn khi phát liên tục. Số đo hiện có chưa cô lập tác động riêng của Storage, đường truyền và decoder. Timestamp, bounding box và URL bằng chứng tiếp tục lấy từ dữ liệu nguồn trong player hiện tại.

| Phát video AI trong cửa sổ 15 s | PM Round 2 | PM bản cuối | Sup Round 2 | Sup bản cuối |
| --- | ---: | ---: | ---: | ---: |
| Khung đầu (ms) | 1.219 | 1.210 | — | 7.154 |
| Số lần chờ | 4 | 2 | — | 4 |
| Tổng thời gian chờ (ms) | 2.763 | 1.704 | — | 14.219 |
| Playhead (s) | 12,206 | 13,236 | — | 0,784 |
| Khung bị bỏ | 45 | 33 | — | 4 |

Mỗi giá trị là một lượt. Probe Sup Round 2 gặp timeout locator 15 s trước khi thu được điểm đo phát. Ba lượt mở được player đều nhận HTTP 206, giữ cùng element khi đổi phát hiện `DET-B7AC31`, rồi mở canvas GIS và quay lại video. Lần chọn phát hiện này không phát sinh sự kiện seek. Kết quả tua dùng probe timeline riêng. Sup bản cuối vẫn có buffering đáng kể.

Kiểm tra PM/Sup bản cuối xác nhận Hộp thư có dữ liệu trước khi tải MapLibre, bản đồ trong hồ sơ và Báo cáo hiển thị canvas, mở được hồ sơ cá nhân và F5 tải lại Báo cáo. Phiên riêng chuyển PM sang Sup trong cùng browser context ghi logout 204, GET phiên sau logout 401, GET dữ liệu Hộp thư Sup 200, Sup bị chặn khi mở route PM và không có IndexedDB.

### Đo lặp các màn ưu tiên

Hai phiên mới mỗi vai trò và build. Bảng ghi median (min–max) của số mẫu thành công. `T` là timeout. Lượt mở đầu dùng cùng chuỗi điều hướng sau Dashboard, vì vậy một số nguồn có thể đã prefetch trước khi mở. Lượt quay lại dùng cùng phiên. Bảng toàn menu ở trên dùng lượt riêng sau khi bộ điều phối đã ghi dấu chuẩn bị.

| Mốc (ms) | PM Round 2 | PM bản cuối | Sup Round 2 | Sup bản cuối |
| --- | ---: | ---: | ---: | ---: |
| Dashboard từ đầu tài liệu đăng nhập | 16.847 · 1 T | 13.884 (13.791–13.976) | 12.676 (11.230–14.122) | 11.494 (10.945–12.043) |
| Dashboard sau F5 | 8.201 (8.070–8.331) | 8.492 (8.409–8.574) | 2 T | 6.774 (5.943–7.604) |
| Hộp thư lần đầu | 844 (824–864) | 436 (349–523) | 3.760 (3.495–4.025) | 3.238 (2.970–3.505) |
| Gói sửa chữa lần đầu | 9.898 (7.989–11.806) | 8.724 (8.710–8.738) | 9.750 (8.927–10.572) | 9.695 (8.897–10.492) |
| Báo cáo lần đầu | 3.381 (3.058–3.703) | 3.367 (3.201–3.533) | 3.972 (3.892–4.051) | 3.640 (3.405–3.874) |
| Báo cáo quay lại | 642 (399–885) | 603 (511–694) | 701 (680–721) | 823 (799–846) |
| Dự án lần đầu | 9.144 (7.771–10.516) | 7.995 · 1 T | 8.607 (7.808–9.405) | 10.351 · 1 T |
| Dự án quay lại | 127 (75–178) | 4.219 (150–8.287) | 207 (192–221) | 168 (141–195) |
| Mở bảng bảo hành trong chi tiết dự án | 5.993 (3.505–8.480) | 3.446 (2.490–4.401) | 3.741 (3.464–4.017) | 3.463 (2.906–4.019) |
| Đợt bay lần đầu | 2.716 (2.560–2.871) | 1.277 (49–2.504) | 1.795 (1.517–2.072) | 1.257 (1.014–1.500) |
| Điều phối nhanh lần đầu | 4.480 (4.388–4.572) | 4.781 (4.631–4.930) | 3.093 (3.016–3.170) | 3.059 (3.021–3.097) |
| Hồ sơ tài khoản lần đầu | 2.185 (1.998–2.372) | 2.226 (1.864–2.587) | 2.264 (1.981–2.547) | 1.970 (1.967–1.973) |
| Hồ sơ tài khoản quay lại | 75 (17–133) | 87 (21–152) | 102 (100–104) | 138 (83–193) |
| Hồ sơ tài khoản F5 | 6.370 (4.008–8.731) | 4.188 (4.025–4.351) | 4.813 (4.640–4.985) | 3.944 (3.883–4.004) |

Đo lại Profile dùng ô đơn vị công tác đã đọc xong, bao gồm kết quả rỗng hợp lệ từ Backend. Toàn bộ lượt đo lặp có tám phiên và không ghi lỗi JavaScript chưa xử lý. Cỡ mẫu hai lượt không đủ báo p95.

Giữ các thay đổi Round 3 vì đối chứng chưa quy được phần chậm hơn về một thay đổi cụ thể. Hai timeout lượt đầu Dự án bản cuối đi cùng một GET primary-project-manager còn chờ ở PM và một GET cùng nhóm bị hủy ở Sup, trên tổng 46–49 GET trong cửa sổ đo. Một lượt quét khác đã gặp timeout Dự án Sup ở Round 2 trong lúc đọc tim tuyến. Các mốc F5 Dự án Sup là 11.225 → 9.887 ms. Bảng bảo hành trong chi tiết chỉ xác nhận panel mở. Sup Báo cáo quay lại chậm hơn cả hai lượt đo lặp. Mốc báo cáo phụ thuộc nội dung tổng quan và danh mục tuyến, còn việc trì hoãn MapLibre đã được kiểm riêng bằng canvas và trace tải asset.

### Nghiệm thu

- PM và Sup mở cùng ảnh phản ánh thật qua GET evidence HTTP 200. Ảnh 1.864 × 4.032 px giải mã được trên cả hai vai trò. Hộp xem giữ tỷ lệ ảnh, phóng to được và đóng bằng Escape.
- Typecheck và build Vite chế độ Ubuntu thành công. Build cảnh báo chunk trên 500 kB. Regression **215/215** bao gồm ETag, If-Match, CSRF, quyền, journal, readback và cache isolation. Kiểm tra Playwright dùng dữ liệu đọc thật, thao tác ghi nghiệp vụ được kiểm trong regression. `git diff --check` qua.
- Mục tiêu dưới 200 ms chưa đạt ở mọi menu. Các mốc mở đầu Dự án, Gói sửa chữa và Dashboard vẫn mất nhiều giây. Thời gian warm-up, GET hủy trong chuỗi điều hướng và buffering Sup là các giới hạn còn thấy trong phép đo cuối. Tách thời gian mạng, Storage và decoder cần thêm dữ liệu ngoài phép đo FE này.
- Trace ở `%TEMP%\roadguard-final-office.jsonl`, `roadguard-final-paired.jsonl`, `roadguard-final-seek.jsonl`, `roadguard-final-media.jsonl`, `roadguard-final-session.jsonl`, `roadguard-final-smoke.jsonl` và `roadguard-final-image-retry.jsonl`. Kết quả cuối dùng localhost kết nối Ubuntu. Vercel trong các mục trước là phép đo lịch sử.
