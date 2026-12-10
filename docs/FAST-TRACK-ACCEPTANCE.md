# Nghiệm thu Fast Track PM và Supervisor

## 1. Phạm vi và nguồn

Baseline `6ac18c04` trên `integration/hoang-khoa-release`. Nghiệm thu trên localhost:5175 dùng dữ liệu thật để đọc và localhost:5189 dùng fixture cho các command. Cổng fixture có proxy trỏ về loopback không có Backend và Playwright xử lý toàn bộ API.

Nguồn nghiệp vụ gồm OpenAPI, FE API Catalog, tài liệu 17_10 và các biên bản Fast Track lịch sử. Nguồn thiết kế gồm AGENTS.md, RoadGuard Web Skill, Design System, Component Catalog và UI Patterns. Các tham chiếu legacy trong skill không được dùng để suy ra contract hiện tại.

## 2. Function inventory và quyền

| Bề mặt | PM | Supervisor | Bằng chứng |
| --- | --- | --- | --- |
| `/{role}/fast-track`, alias `/{role}/dispatch` | Điều phối nhanh | Xử lý cấp bách | LIVE_READ_VERIFIED riêng từng phiên. |
| Chọn dự án, lọc đội và trạng thái, đặt lại | Dự án được phép đọc | Dự án được phép đọc | SOURCE_VERIFIED. Danh sách và bộ lọc hiện trên ảnh live. |
| Deep link `projectId`, `defectId`, `itemId`, `open=prepare` | Chi tiết bản ghi phù hợp | Chi tiết trong phạm vi đọc | SOURCE_VERIFIED. Chưa có browser matrix cho link xung đột và notification. |
| Chi tiết, hạng mục và điều kiện thi công | Đọc, lập phương án nếu phù hợp | Đọc theo scope | LIVE_READ_VERIFIED mở chi tiết. Một GET Defect chi tiết của Supervisor trả 403 và trang có cảnh báo. |
| Chính sách, lịch sử, dự thảo, ban hành, thu hồi | Theo project và version | Đọc lịch sử trong phạm vi | PM mở form live. Ghi chính sách BLOCKED_UAT. |
| Phạm vi độ phủ và chứng từ | Đọc dữ kiện được phép | Chọn nguồn, phê duyệt và thay thế có điều kiện | Supervisor mở form live. Ghi và upload BLOCKED_UAT. |
| Lập phương án và giao việc có điều kiện | Kiểm tra trạng thái, hồ sơ nguồn, checklist, policy, đội | NOT_APPLICABLE cho command PM | SOURCE_VERIFIED. Ca đổi phiên khi chuẩn bị gửi đạt automated test. Chưa có hồ sơ live đủ nguồn để nghiệm thu giao việc. |
| Xem nhiệm vụ, bản nộp và bằng chứng | Mở Field Tasks bằng project và task ID đầy đủ | Đọc qua các màn được cấp quyền | FIXTURE_VERIFIED bàn giao PM và ảnh ở Field Tasks cho cả hai vai trò. |
| Cấp và thu hồi quyền phát sinh | Command trong scope hợp lệ | NOT_APPLICABLE cho command PM | FIXTURE_VERIFIED ca cấp, thu hồi và version conflict trên route Field Tasks. |
| Field Discovery, khai báo muộn | Đọc và quyết định theo quyền | Đọc theo quyền | FIXTURE_VERIFIED ca late-fast và late-sup. FIELD-CONTRACT-001 vẫn CONTRACT_UNVERIFIED. |
| Bản nộp và nghiệm thu | Rà soát bản nộp và ghi quyết định theo contract | Xác nhận ở bước được contract cấp | FIXTURE_VERIFIED cho đọc bằng chứng và lựa chọn rà soát PM. Xác nhận hoàn thành live BLOCKED_UAT. |

## 3. Workflow và trạng thái

- Hồ sơ nguồn có thể đi từ Report/Case hoặc Survey đến Defect. Luồng chuẩn bị dùng căn cứ nguồn hợp lệ để tạo hoặc tìm Repair Package và đề xuất Repair Item Fast Track trong phạm vi nghĩa vụ.
- PM giao hạng mục `ReadyToAssign` theo policy revision, hồ sơ nguồn và đội được phép. Assignment nối đến Field Task. Receipt được đối soát qua GET hạng mục và GET nhiệm vụ. Giao việc có điều kiện còn phụ thuộc kiểm tra thi công hiện trường.
- Crew dùng Mobile để nhận nhiệm vụ, đo, thực hiện các bước hiện trường được cấp và nộp bằng chứng. Field Observation, Observation Grant và Late Claim phát sinh theo điều kiện riêng của từng hồ sơ.
- PM rà soát bản nộp. Bước xác nhận hoàn thành dành cho vai trò và trạng thái do contract quy định. Trạng thái hoàn thành Field Task không được dùng làm xác nhận nghiệm thu.
- Normal dùng luồng kế hoạch và phê duyệt tương ứng. Fast Track dùng chính sách và nguồn đã ghim. Việc chuyển sang Normal là hành động riêng khi hồ sơ cho phép.

## 4. API inventory

Các đường dẫn bên dưới tương đối với `/api/v1`. Query lọc và phân trang được service truyền tới đúng tài nguyên. WebSession dùng cookie. Command gửi CSRF. Các command có journal dùng Idempotency-Key và If-Match theo contract. GET có version kiểm tra validator qua helper dùng chung.

| Method và path | Query, DTO và phản hồi | Quyền, kiểm tra và readback |
| --- | --- | --- |
| GET `/auth/web/session`, GET `/auth/web/csrf` | Session web và request token | Hai phiên độc lập. Live quan sát HTTP 200. |
| GET `/projects`, `/projects/overviews`, `/projects/{p}/members`, `/catalog/defect-types` | Project catalog, thành viên và tên loại | Catalog theo actor. Đội hiện trường được lọc theo role và hiệu lực. |
| GET `/projects/{p}/defects`, `/projects/{p}/defects/{d}` | Danh sách và detail Defect có version | Phạm vi dự án và quyền đọc Defect. UI báo lỗi khi GET chi tiết bị từ chối. |
| GET `/projects/{p}/repair-packages`, `/{pkg}/items` dưới collection gói, `/{item}`, `/{item}/history`, `/{item}/eligibility`, `/{item}/source-defect` dưới collection item | Package, item, history, eligibility, source Defect | Dùng project, package, item, Defect và obligation đầy đủ để đối chiếu. |
| GET `/projects/{p}/field-inspection-tasks` và `/{task}` | Danh sách phân trang và task có assignment | Xác minh Defect, task và assignment. Hồ sơ nhận chuyển dùng dự án gốc khi phù hợp. |
| GET `/projects/{p}/road-coverage` và geometry theo road section/version | Scope, source, hiệu lực, lịch sử và geometry | Đọc đúng phiên bản tuyến. Bổ sung layout/map publication theo hồ sơ nếu có. |
| GET `/projects/{p}/repair-policies`, `/drafts/{id}`, `/revisions/{id}` dưới policy | Collection theo kind, limit và cursor. Chi tiết draft và revision | Collection policy PM. Đọc đúng checklist và phiên đã ban hành. |
| POST `/projects/{p}/repair-policies/drafts`, PUT `/drafts/{id}`, POST `/drafts/{id}/publish`, POST `/revisions/{id}/revoke` | `RepairPolicyDefinitionInput` hoặc `RepairPolicyReasonInput`. Receipt có draft/revision và version | PM. Đối chiếu receipt với GET draft/revision, giữ nội dung và version khi đối soát. |
| POST `/projects/{p}/road-coverage` | `RoadCoverageInputDto`, response có lịch sử xác nhận | Supervisor. Kiểm scope hash, hồ sơ nguồn, version, hiệu lực và bản thay thế. GET đối chiếu lịch sử. |
| POST `/projects/{p}/repair-packages` và POST `/projects/{p}/repair-packages/{pkg}/items` | Nguồn Defect/phạm vi và `RepairItemProposeInput`. Receipt gói và hạng mục | PM. Dùng ETag chính xác của Defect/gói. Kiểm obligation và mode khi đọc lại. |
| POST `/projects/{p}/repair-packages/{pkg}/items/{item}/assign` | `RepairItemAssignInput` gồm policy, lý do và task có hồ sơ nguồn. Receipt item, task, assignment | PM. Kiểm version của item, policy, checklist, đội và source. GET đối chiếu item và task. |
| GET Survey/dataset/AI facts và evidence content qua source resolver | Detection, decision, frame, file version và nguồn tương ứng nếu có | Khớp đúng nguồn và version. Thiếu quyết định hoặc bằng chứng thì không dựng hồ sơ giả. |
| Field Tasks, Field Discovery và hồ sơ sửa chữa liên kết | Grants, late claims, attempts, reviews và ảnh đã ký | Quyền và DTO của module đích. Chi tiết bằng chứng ở báo cáo Đo đạc. |

## 5. Validation inventory

| Form | Trường và điều kiện |
| --- | --- |
| Lập phương án | Phương án, checklist và lý do. Khoảng lý trình theo scope tuyến từ Backend. Kiểm đầu/cuối và đối chiếu lại phiên bản trước ghi. |
| Giao việc | Đội hiện hành thuộc dự án đúng scope. Policy đã ban hành khớp loại lỗi và checklist. Source pins khớp hồ sơ. Loại số đo hợp lệ. Hạn UTC+07:00 có giá trị và còn ở tương lai đối với lệnh mới. Phạm vi và chỉ dẫn theo giới hạn 1.000 ký tự. Dữ liệu nguồn được kiểm tra lại trước ghi. |
| Chính sách | Loại lỗi, checklist, danh sách phép đo, đơn vị, min/max, quy tắc dừng và lý do. Kiểm quy tắc số đo ở service và giữ version draft/revision. |
| Độ phủ | Nghĩa vụ, scope hash, nguồn bàn giao và căn cứ có file/version, ngày hiệu lực, lý do, xác nhận cần thay thế. Tách ngày bắt đầu và kết thúc theo UTC+07:00. |
| Cấp/thu hồi quyền | Assignment/Crew hiện hành, tuyến/segment, khoảng lý trình, thời gian bắt đầu/kết thúc, policy, phương án và lý do thu hồi. Fixture kiểm thứ tự ngày, focus, CSRF, idempotency, version và GET. |
| Khai báo muộn và review | Giữ ảnh, ID/hash nguồn và lý do. Ba xác nhận độc lập đối với quyết định nhận kết quả nếu workflow yêu cầu. Quyết định PM và bước Supervisor có quyền riêng. |

Ma trận inline error, focus đầu tiên và lỗi backend theo từng trường của form chính sách, tạo phương án, giao việc và độ phủ vẫn thiếu bằng chứng browser đầy đủ. Test Node kiểm tra các trường nguồn của form giao việc. Ca cấp quyền và thu hồi được kiểm trong browser fixture ở module đích.

## 6. Thay đổi UI và dữ liệu

- Icon Lucide trong các màn Fast Track thay các ligature hiện ra thành chữ khi font icon không tải. Tái sử dụng nút, select, modal và theme RoadGuard hiện có.
- Bộ lọc đội sử dụng ID thật và đúng dự án, tránh gộp hai nhân sự trùng tên. Khi đổi project hoặc phiên, filter đội trở về toàn bộ.
- Dùng token theme cho thông báo lỗi và phần tóm tắt giao việc. Thu gọn giải thích chỉ dẫn, giữ giới hạn và mục đích gửi nội dung cho đội.
- Sau khi có receipt, form giao việc bỏ GET nguồn/chính sách chuẩn bị lệnh mới. Các GET đối soát được thực hiện qua journal theo receipt.

## 7. GIS, hồ sơ nguồn và điểm bàn giao

Các tham chiếu geometry, phiên bản tuyến, bộ phân đoạn và lý trình mang scope đọc từ Backend. Form giữ giá trị mét trong validation và payload. Chưa có ca live map tile được phép cho tọa độ thật. Fixture liên kết xác minh điều hướng theo task ID, hiển thị ảnh và dữ kiện nguồn. Chưa có bằng chứng full-route Fast Track cho mọi tình huống thiếu GPS, bản đồ và trích xuất metadata.

## 8. Recovery và session isolation

Journal phân biệt lệnh lỗi rõ ràng, transport chưa biết kết quả và receipt cần GET đối soát. Khi giữ lệnh chưa biết kết quả, command giữ method, path, body, key và ETag cũ. Sau receipt, service chỉ GET đối soát. Mock trong test đổi phiên giữa GET đội và bước đọc hồ sơ tiếp theo xác minh service dừng trước request tiếp theo và journal. Modal được gắn scope theo phiên và project. Browser fixture chưa bao phủ đầy đủ đổi phiên trong lúc chờ CSRF, sau khi POST phát đi và chuyển task khi ảnh đang tải.

## 9. Browser, Network và responsive

| Vai trò | Live read | Viewport và giao diện | Hạn chế |
| --- | --- | --- | --- |
| PM | Đăng nhập, mở Fast Track, xem hai hồ sơ mẫu, mở chi tiết và chính sách | Sáu viewport × Light/Dark. Các snapshot danh sách không tràn ngang. | Alias đã mở và phát sinh GET, lần lấy mẫu cuối đo trước khi card sẵn sàng. Chưa có hồ sơ phù hợp để phát lệnh trên live. |
| Supervisor | Đăng nhập, mở Fast Track và alias, xem hai hồ sơ mẫu, mở chi tiết và phê duyệt độ phủ | Sáu viewport × Light/Dark. Các snapshot danh sách không tràn ngang. | Một GET chi tiết Defect HTTP 403. Form có cảnh báo theo dữ liệu đọc. Chưa submit live. |

Viewport 1920×1080, 1440×900, 1366×768, 1280×720, 768×1024 và 390×844. Hai vai trò dùng context riêng. Browser cuối không ghi nhận lỗi JavaScript. Font bên ngoài không được báo loaded trong mẫu. Ảnh thu được thể hiện fallback font và icon SVG. Ảnh modal chỉ đại diện viewport đã mở. Viewport của từng form, keyboard focus và khả năng cuộn đến hành động cuối chưa có ma trận đầy đủ.

Network đã bỏ ID thật khỏi path, không giữ cookie/body/token. Trước/sau có khác biệt số request vì mở thêm form và độ trễ tải khác nhau. Mẫu đủ xác nhận hoạt động đọc theo role và không có mutation nghiệp vụ, chưa dùng để kết luận tương đương request 1:1.

## 10. Fixture và regression

- Playwright fixture 9/9. Fast Track → Field Tasks, late-fast, late-sup, ảnh PM, ảnh Supervisor, cấp quyền, conflict khi cấp/thu hồi, ACCEPT và SUPPLEMENT bản nộp.
- Automated tests 461/461. Inbox 25/25. Drone/Survey/AI 127/127. Fast Track 6/6.
- TypeScript và production build exit 0. Vite cảnh báo chunk MapLibre trên 500 kB. Git diff --check đạt.
- Runner forms CJS lịch sử lỗi `Unmocked ../versionEtag` khi load source với bộ mock cũ. Kết quả runner này không được dùng làm bằng chứng.

## 11. Backend gaps và giới hạn nghiệm thu

Giữ 11 mục phối hợp hiện có, gồm FIELD-CONTRACT-001. HTTP 403 trên một chi tiết Defect của Supervisor được ghi như bằng chứng quyền truy cập của mẫu, chưa đủ để kết luận lỗi Backend. Bản vá đạt regression và phần live read/fixture nêu trên. Các command nghiệp vụ trực tiếp Fast Track, ma trận lỗi từng form, tình huống đổi phiên ngoài case automated, và full-route GIS chưa đủ bằng chứng nghiệm thu toàn module.

## 12. Artifact

- [Browser và Network trước sửa](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-before>)
- [Browser và Network sau sửa](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-final>)
- [Playwright fixture](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-fast-handoff-fast-track-final/results-selected.json>)
- [Suite 461 tests](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-all-verified.log>)

## 13. Nghiệm thu bổ sung từ c7804077

| Vai trò | Luồng kiểm chứng trên route Fast Track | Bằng chứng | Phạm vi còn mở |
| --- | --- | --- | --- |
| PM | Danh sách, lịch sử, tạo dự thảo, sửa, ban hành, đọc revision và thu hồi chính sách | FIXTURE_VERIFIED. 5 ca, 73 request, 5 mutation fixture. GET 503 sau tạo phục hồi bằng GET. PUT 422 cho phép sửa và gửi lại. Thu hồi khi version đã đổi giữ lý do, không POST. Validator yếu hợp lệ khi đọc. If-Match mạnh khi ghi. | Ma trận lỗi theo từng trường, từng quy tắc đo và đổi phiên ở từng giai đoạn chưa đủ bằng chứng browser. |
| PM | Lập gói mới và đề xuất item từ alias dispatch, deep link bằng projectId + defectId + open=prepare | FIXTURE_VERIFIED. Lý trình ngược chiều chặn ghi. Kiểm scope vật lý, payload gói/item, CSRF, key riêng, If-Match và GET đọc lại từng tài nguyên. | Ca tiếp tục gói đã có và đầy đủ xung đột nguồn chưa có bằng chứng browser. |
| PM | Giao việc mới từ phiếu FIELD | FIXTURE_VERIFIED. Hai đội trùng tên giữ ID riêng, đội hết hiệu lực bị loại. Hạn quá khứ và nội dung trên 1.000 ký tự chặn ghi. Kiểm loại đo, tuyến, policy, hạn UTC+07:00, receipt, hai GET và đường dẫn Field Tasks với ID đầy đủ. | Chưa phủ toàn bộ tổ hợp quyền khác dự án, policy hết hiệu lực, thiếu pin, lỗi máy chủ theo trường và đổi phiên. |
| PM | Đối soát assignment đã có receipt | FIXTURE_VERIFIED. GET item 200 → GET task 503, sau đó GET item 200 → GET task 200. Hai lượt gửi 0 POST. | Fixture có receipt tồn tại từ trước. |
| Supervisor | Chọn nghĩa vụ và nguồn, phê duyệt độ phủ thay thế, đọc lại lịch sử | FIXTURE_VERIFIED. 2 ca, 17 request, 1 POST. Thiếu chứng từ hoặc xác nhận chặn ghi. Kiểm scope hash, version file, ngày UTC+07:00, bản thay thế, CSRF, key và ETag. GET 503 phục hồi bằng GET. Supervisor không thấy nút chỉnh chính sách. | Upload và ma trận lỗi theo từng trường bằng browser còn mở. |

PM chọn một revision và xác nhận thu hồi dựa trên version của revision đang xem. GET trước ghi chỉ đối chiếu version đó. Journal assignment đánh dấu đã đối soát sau khi GET thành công trong phiên hiện tại. Khi danh sách có binding đã đọc, UI mở nhiệm vụ và vẫn giữ receipt để tránh gửi lại lệnh. Nếu GET thất bại, UI giữ hành động đối soát.

Form chính sách PM và phê duyệt Supervisor có ảnh ở sáu viewport chuẩn trong Light/Dark, thao tác thử đến nút cuối thành công. Form lập gói và giao việc có thêm 24 ảnh ở cùng sáu viewport trong Light/Dark. Nút cuối cuộn tới và thao tác thử được trên mọi kích thước. Toast thành công của bước lập gói từng che nút giao việc tại viewport nhỏ. Lượt đạt đóng toast bằng nút dismiss có sẵn trước khi kiểm tra. GIS, filter đổi project, tham số xung đột, notification và session isolation trong lúc chờ CSRF hoặc sau POST vẫn chưa đủ bằng chứng. 9 ca Field Tasks kế thừa 232 request và 7 mutation. Các lượt Network khác phạm vi thao tác nên số đếm chỉ dùng mô tả, chưa có phép so trước/sau đồng điều kiện.

Live read trên localhost:5175 dùng hai browser context riêng. CSRF 200, mỗi vai trò thấy hai hồ sơ, browser tải Be Vietnam Pro và JetBrains Mono, không có lỗi JavaScript trong mẫu. GET `/api/v1/projects/{projectId}/defects/{defectId}` của Supervisor trả 403 `access_forbidden`, correlation ID `3689bce3-51fe-4d07-bc33-9d13c07f3c70`. API Catalog API-071 quan sát PM và ghi quyền `NOT_VERIFIED`. OpenAPI có đường đọc `.../items/{itemId}/source-defect`, quyền Supervisor và tương đương dữ liệu trong hồ sơ mẫu vẫn `CONTRACT_UNVERIFIED`. Live mutation là BLOCKED_UAT. Danh sách 11 mục Backend được giữ, FIELD-CONTRACT-001 vẫn CONTRACT_UNVERIFIED. Report 3 tiếp tục hoãn.

- [Playwright chính sách và ảnh](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-closeout-policy/>)
- [Playwright độ phủ và ảnh](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-closeout-coverage/>)
- [Playwright lập gói và giao việc](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-closeout-assign-new.json>)
- [Ma trận ảnh lập phương án và giao việc](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-closeout-forms/>)
- [Ảnh form lập phương án](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-closeout-prepare.png>)
- [Ảnh form giao việc](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-closeout-assign-new.png>)
- [Network đối soát assignment](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-closeout-assignment.json>)
- [Network live PM và Supervisor](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-closeout-live/network-and-views.json>)
- [Regression](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-closeout-final-regression.log>)
- [Typecheck và build](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-closeout-final-build.log>)

## 14. Nghiệm thu cuối trên baseline f565aedf

| Phạm vi | Trạng thái | Kết quả |
| --- | --- | --- |
| PM · toast và thao tác giao việc | FE_IMPLEMENTATION_ACCEPTED · FIXTURE_VERIFIED | Modal chừa khoảng theo chiều cao vùng toast ở màn nhỏ. Playwright kiểm 390×844, 768×1024, 1366×768, 1440×900 trong Light/Dark khi toast còn hiện. Ca 390×844 Dark bấm thật, giữ thao tác và thời gian hiển thị toast. |
| PM · validation và preflight giao việc | FIXTURE_VERIFIED | Hạn quá khứ và tổng chỉ dẫn trên 1.000 ký tự có lỗi inline và liên kết hỗ trợ đọc màn hình. Policy bị thu hồi, pin phân đoạn thay đổi và đội mất quyền đều chặn POST. Lỗi `422 due_at_must_be_future` đưa focus về trường hạn, hiện mã tham chiếu, giữ dữ liệu. Sửa hạn gửi với key mới. |
| PM · giao việc và đối soát | FIXTURE_VERIFIED | Lập gói → đề xuất item → một POST assign → receipt → GET task 503 → đối soát → GET task 200 → Xem nhiệm vụ theo đúng task/project. Tiếp tục từ receipt gói đã GET xác minh chỉ POST item. Quy trình bắt đầu với gói tạo ngoài pipeline vẫn mở. |
| PM · dự án và liên kết | FIXTURE_VERIFIED | Tham số item/Defect xung đột không mở chi tiết. Đổi dự án xóa các tham số hồ sơ cũ và reset bộ lọc đội. Giữ GET của dự án A đến sau khi chuyển sang B không làm hiện hồ sơ A ở B. |
| Supervisor · chứng từ và độ phủ | FIXTURE_VERIFIED | Kiểm kiểu và dung lượng PDF, thay hoặc bỏ tệp, trạng thái đang xác minh, lỗi signed PUT và retry cùng phiên. Đọc lại file ID, checksum, version và nguồn gắn với nghĩa vụ. Phê duyệt lần đầu và GET lịch sử thành công. UI hiện trạng thái bận, chưa có tiến độ theo byte. |
| Cách ly phiên PM/Supervisor | FIXTURE_VERIFIED | Sáu ca Chromium tại lớp command, dùng journal, Axios và auth store thực. Đổi tài khoản khi chờ GET hoặc CSRF tạo 0 POST. Đổi sau khi gửi ghi nhận một POST, không trả thành công từ phiên cũ và không có journal tương ứng ở tài khoản mới. |
| Localhost:5175 | LIVE_READ_VERIFIED | PM và Supervisor đăng nhập, CSRF 200, mở Fast Track và đọc dữ liệu. Font Be Vietnam Pro và JetBrains Mono đã tải. Mọi lệnh ghi trong lượt nghiệm thu chạy bằng fixture. |
| Supervisor · đọc nguồn | LIVE_READ_VERIFIED · CONTRACT_UNVERIFIED | GET Defect trực tiếp trả 403 `access_forbidden`, correlation ID `f17cf2e7-a1c0-42f0-ae05-d25cfa2640ef`. Cùng phiên Supervisor đọc GET item `source-defect` được 200, correlation ID `ad219224-3e3c-479f-9735-8c69b0c2be5f`. Handoff xác nhận quyền theo ReadItem. DTO mẫu khớp Defect và có nguồn/bằng chứng. Phiên bản tuyến và phân đoạn vắng mặt, quyền đọc Defect trực tiếp còn cần xác nhận. |
| Ghi live | BLOCKED_UAT | Chưa có fixture nghiệp vụ được duyệt ghi trên Backend thật. |

Ảnh trước sửa được dựng lại từ bố cục baseline trong fixture vì bản chụp đầu bị ghi đè. Lần chạy trực tiếp trên bố cục cũ ghi nhận toast chặn pointer. Ảnh sau sửa được chụp với toast đang hiện và nút cuối trong viewport.

Còn thiếu bằng chứng browser cho đổi ảnh khi request đang chạy, notification handoff, tổ hợp lỗi từng trường của các form khác và GIS đầy đủ của hai role. Ca lập phương án xác minh lý trình cùng routeVersionId trong payload fixture. Chưa có nghiệm thu map tile live. FIELD-CONTRACT-001 giữ CONTRACT_UNVERIFIED. Report 3 tiếp tục hoãn.

Typecheck, production build và `git diff --check` đạt. Regression 462/462, Fast Track 7/7. Đối chiếu đúng tên ca trên lượt regression cuối xác nhận Inbox 25/25 và Drone/Survey/AI 127/127. Build còn cảnh báo kích thước chunk MapLibre.

- [Ảnh BEFORE](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-final-before-forms/assign-390-light.png>)
- [Ảnh AFTER và ma trận toast](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-final-recovery-forms>)
- [Giao việc và đối soát](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-final-recovery-forms.json>)
- [Preflight và lỗi hạn từ server](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-final-preflight.json>)
- [Đổi dự án và liên kết](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-final-scope.json>)
- [Đọc lại gói đã có receipt](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-final-existing-forms.json>)
- [Tải chứng từ và độ phủ](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-final-upload/results.json>)
- [Cách ly phiên](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-final-session.json>)
- [Network live PM và Supervisor](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-final-defect-live/network-and-views.json>)
- [Regression 462 ca](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-final-verified-all.log>)


## Targeted Fast Track / Normal / FIELD / road coverage — 10/12/2026

Baseline: `03ec031ffc65f2079fce84b3c5d2b0305275074d`, branch integration/hoang-khoa-release. Chỉ thay đổi FE trong worktree integration; không mutation/upload live, không sửa Backend/Mobile.

### Thay đổi đã triển khai

- Nguồn FIELD bỏ giới hạn 5 nhiệm vụ, đối chiếu review theo submissionId và thời gian mới nhất; bỏ các dòng tùy chọn rỗng, phân biệt lỗi đọc với chưa nộp. Giữ service chứng cứ Offline.
- Normal/Fast Track dùng một ô Phương án và căn cứ sửa chữa (2.000 ký tự), ánh xạ repairPlan/reason cho lệnh mới. Giữ checklist, formal scope preflight và journal đang chờ.
- Giao Fast Track bỏ hoàn toàn accordion bổ sung; một ô chỉ dẫn tối đa 1.000 ký tự. Lệnh mới gửi instructions/reason cùng nội dung, measurementScope JSON `{}`. Phục hồi cả journal cũ hai ô và journal mới một ô; không đổi body/key đã lưu.
- Nhãn lý trình và lệch ngang được làm rõ; lệch ngang không phải dung sai lý trình. Hiển thị observedChainageMeters khi nguồn thực sự có. Không suy GPS thành lý trình.
- Bổ sung mapping missingReasons thực tế, mỗi nguyên nhân một dòng, gộp mã thử nghiệm đồng nghĩa; không đổi eligibility.
- Form độ phủ đổi nhãn theo loại nguồn, hướng dẫn thiếu căn cứ bảo trì, đọc tên PDF thật, chỉ hiện supersession khi có lựa chọn; đổi nghĩa vụ reset supersedesId và xác nhận đối chiếu. Cảnh báo advisory cho lịch sử chưa bị thay thế có cùng road/locationVersion, bao toàn phạm vi và giao thời hạn; không tạo guard BE.
- GET thành công báo cập nhật thông tin; POST có receipt/readback khớp báo xác nhận độ phủ. Sau xác nhận làm mới query coverage và invalidation repair workflow/eligibility hiện hành. Xác nhận đã lưu không đồng nghĩa đủ điều kiện thi công.

### LIVE_READ_VERIFIED

Hai phiên được ủy quyền PM/Supervisor trên HTTPS localhost:3000, dự án **Kênh Đông Report**, PRJ-KENHDONG, `6c7a841c-c57d-4270-90f2-42ab7b25d74e`. Không dùng dự án tên gần giống.

- Hai gói: `88e6d449-8b6a-4dcc-b4ec-44d53c713a50` / DEF-D0A2C62F và `8ac28023-b966-4e4d-914c-d6641d9f1233` / DEF-2A78A32D. GET road-coverage Supervisor HTTP 200.
- Response không có MAINTENANCE_BASIS trong sources. Có HANDOVER `59248a21-2718-4be9-a846-d97db4559f03` và WARRANTY `3755193a-2c1c-435b-a30a-230d46a054a0`, cùng file `1389f937-6198-456a-97a0-a1cc224540a3`; metadata tên RG-DEMO-KENH-DONG-handover-DEMO.pdf. SOURCE_NOT_EXTERNALLY_VERIFIED không đồng nghĩa TEST_ONLY hoặc xác minh pháp lý.
- Không thể từ response phân biệt chưa upload với upload chưa VERIFIED/sai purpose. SUP cần bổ sung PDF căn cứ bảo trì qua luồng upload hiện hữu, đúng project/target/purpose và VERIFIED, sau đó readback nguồn. HANDOVER không tự biến thành MAINTENANCE_BASIS. Chưa upload để nghiệm thu live.
- Warranty đang ACTIVE, scope PROJECT, thời hạn 09/12/2026–09/12/2027; form hiển thị nguồn, tên PDF và thông tin thời hạn. Chuyển sang bảo trì hiển thị thiếu nguồn và hướng dẫn.
- Supersession của nghĩa vụ 93b364b1 có hai lựa chọn chưa bị thay thế, mặc định không thay thế. Bản `82c10951` đã bị `17a4d80c` thay thế. `17a4d80c` và `a60b343d` cùng nghĩa vụ còn giao thời hạn. Không thay thế giữ bản cũ cùng tham gia resolver; thay thế loại bản cũ khỏi resolver kể cả successor hiệu lực tương lai. Không tự thay thế nghĩa vụ khác.
- PM mở form phương án thật: một textarea, đủ bốn trường phạm vi và checklist. Supervisor không có command giao việc PM. Các hạng mục đã giao vẫn báo thiếu đánh giá/mốc bắt đầu/quyền thi công; không ép đạt.

### Kiểm chứng và giới hạn

- Targeted regression **16/16 PASS**, gồm payload JSON hợp lệ/giới hạn, journal cũ/mới, missingReasons, supersession/ambiguity và source panel.
- Full regression lần đầu bị giữ tiến trình sau các test do handle/timer. Lần có --test-force-exit hoàn tất **497 tests: 495 PASS, 2 FAIL**. Một lỗi sandbox đọc vite.config.ts; ca proxy chạy lại với quyền phù hợp **1/1 PASS**. Lỗi còn lại có sẵn tại tests/defectContextAndCoverageFilter.test.mjs: assertion yêu cầu biến raw, HEAD source sử dụng recordedStatusRaw. Không báo toàn suite PASS, không sửa source ngoài phạm vi cho regex.
- TypeScript --noEmit PASS; production build tsc -b + Vite PASS (33.39s); LAB_CHUNKS=0 theo đúng FormsControlsLab/SystemExperienceLab; git diff --check PASS. Cảnh báo chunk MapLibre lớn vẫn còn.
- Live chỉ đọc. Mutation, upload, receipt/recovery trên Backend thật **BLOCKED_UAT**; không tuyên bố E2E. Chưa nghiệm thu mọi tổ hợp sparse source trong browser.
- Source BE đọc tập trung ở SHA 5180ab9: Intake.ReadinessAsync kiểm POSITION_CHECKLIST theo tuyến/phân đoạn; Execution resolve coverage theo obligation.Scope. Chưa chứng minh tất cả guard có/không so observedChainageMeters với nghĩa vụ 10–20 m. Kết quả Crew 8/22 m: **NEEDS_BE_VERIFICATION**, không tự bổ sung quy tắc FE.

Bằng chứng: [PM Dark live](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/targeted-pm-proposal.jpg>), [regression](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/targeted-final-regression-force-exit.tap>), [build](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/targeted-build-final.log>). Ảnh PM chỉ thể hiện phần đầu hồ sơ; không coi là bằng chứng toàn form. Form Supervisor quan sát trực tiếp Dark; chưa có ảnh lưu bàn giao. Không tuyên bố ma trận Light/Dark/responsive toàn bộ đạt.

### Final regression check — 2026-12-10

- Starting HEAD c3b944ea1578ac52b8dea14a8846ab40ef5a1f90 inherits baseline 03ec031ffc65f2079fce84b3c5d2b0305275074d (merge-base --is-ancestor exit 0). No production source changed during this check.
- Correct full command: node --test --test-reporter=tap tests/*.test.mjs, with sufficient filesystem/process permissions, including the proxy test. Result: **517/517 PASS**, zero failed/cancelled/skipped/todo; 118 test files. TAP plan 515 plus two nested tests gives 517 total.
- Baseline archive (117 files), same command: **510 total, 509 PASS, 1 FAIL**. The only failure is the existing raw-variable assertion in defectContextAndCoverageFilter.test.mjs. Antigravity's count of 510 is reproducible; its historical all-PASS claim is not reproduced on the unchanged baseline.
- Baseline-to-c3b944ea test diff adds six tests in targetedRepairPresentation.test.mjs and one in fastTrackDispatchDisplay.test.mjs, with one existing test updated in uiRegressionPerfFix.test.mjs. No test file or test declaration was removed. Thus 510 + 7 = 517. package.json has no test script; recursive discovery and tests/*.test.mjs discover the same files.
- The previous --test-force-exit run counted 497: comparison of TAP test names shows 20 late-registered tests missing after asynchronous module initialization (15 existing and five targeted). This flag must not be used for full regression acceptance. The normal run exits successfully without forcing termination. This supersedes the earlier 497-test result, not the historical test record.
- Replaced only the obsolete status-variable assertion with execution of the actual status-label projection: all five statuses, lowercase normalization, fallback fields, lifecycle precedence and unknown status. Production code was not changed to satisfy a source regex.
- HTTPS localhost:3000 listener PID 31336 launches Vite from the integration worktree. Browser GET of FastTrackDispatchModal.tsx returned 200; transformed fileName identifies C:/Users/Admin/.codex/worktrees/roadguard-hoang-khoa-release/FE_Drone_Web and contains the c3b944ea unified instructions/recovery logic.
- No live mutation, Backend investigation, Playwright matrix or build repeated. This is a test-only regression closeout; previous live/UAT limitations remain unchanged.
- Evidence outside production source: final-check-full.tap (517/517), final-check-baseline-full.tap (509/510), final-check-current.tap (discarded force-exit count), under C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/.

### PM chainage assistance — 2026-12-10 (baseline d5b7b4e6)

- Added the shared **Chọn phạm vi trên bản đồ** action to Normal/Fast Track proposal creation and the Fast Track preparation form. The map is lazy-loaded only when opened. Existing ProposalSourcePanel continues to show Crew submission `observedChainageMeters`, submission revision and review provenance; no Crew value is silently copied into the form.
- Existing alignmentService/segmentSetService GETs resolve Defect → current route → confirmed geometry → published segmentation. Defect ID/project, unique current route, returned geometry scope and publication state are verified. A containing segment is displayed only when its ID matches Defect.segmentId. Missing relations remain unknown.
- Selection projects a manually picked route point onto metric LineString EPSG:32648, then applies piecewise chainageCalibration controls. Display distinguishes calibrated stationMeters from geometricOffsetMeters. Source reference is visible. No GPS-distance stationing, stationOrigin fallback, extrapolation, rescaling, or inference from Drone/image GPS.
- Defect geometry and evidence GPS retain separate labels. Drone and image GPS are reference positions, never promoted to precise Defect coordinates. Sources reuse the existing epoch/project/Defect infinite-query key; additional source pages load explicitly. No image/video content is downloaded by this picker.
- Only explicit confirmation updates fromMeters/toMeters; original numeric precision is preserved in the form. Lateral offsets remain manual. Existing range validation, submit guards, DTOs, journal, receipt/recovery and API contracts are unchanged. Pending/locked preparation cannot overwrite held scope. Transferred Fast Track defects cannot transplant location from the origin project; they require responsible-route verification or measurement.
- Fail-closed limits: missing sourced monotone calibration, incomplete/historical/sample geometry, unsupported CRS, ambiguous self-crossing, or canonical-length/polyline mismatch prevents a suggestion. Native curved alignment whose display tessellation does not reproduce canonical metric length is intentionally unsupported for station inference; no approximate station is invented. PM can use sourced Crew data/manual entry or assign measurement.

Verification:

- Targeted tests: **13/13 PASS** (12 new behavioral calculation/scope tests plus existing ProposalSourcePanel cancellation test). Scope checks cover foreign Defect, ambiguous route, historical/foreign geometry, changed publication and unknown segment relation.
- Standard full regression run once after implementation: `node --test --test-reporter=tap tests/*.test.mjs` → **529/529 PASS**, zero failed/cancelled/skipped/todo, exit 0; 527 top-level plus two nested tests. Baseline 517 + 12 new tests = 529. No force-exit or test removal.
- `npm run build` (TypeScript build + Vite production build): **PASS**, exit 0, Vite 31.23s. Existing MapLibre large-chunk warning remains. `git diff --check`: PASS.
- **FIXTURE_VERIFIED**: real MapLibre component in browser at 1440×900 Light and 390×844 Obsidian Dark; real map-tile requests allowed. Route clicks produced increasing calibrated station values; form unchanged before confirmation, manual lateral values preserved after confirmation; Escape cancellation preserved form; project/account changes closed old selection; absent calibration disabled confirmation; Supervisor had no picker and no picker API requests. No browser page exceptions. Mobile dialog scroll reaches confirmation with no dialog horizontal overflow.
- Browser fixture mounted the production shared picker using GET fixtures, not an authenticated live acceptance of both complete forms. Form integration is source-reviewed/typechecked/regression-tested; live PM creation/submission and production dataset calibration remain **IMPLEMENTED_UNVERIFIED**. No live mutation was sent.
- Initial fixture timeout was caused by importing a second Vite-versioned authStore instance; aligning its module URL with the production component resolved it. No production auth change or timeout increase. Browser logs retain a Vite HMR WebSocket local-network warning; app/map interactions passed.

Evidence outside source production (no temporary scripts/screenshots committed):

- `C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/proposal-chainage-full.tap`
- `proposal-chainage-build.log`, `proposal-chainage-build.exit`, `proposal-chainage-regression.exit` in the same directory.
- `chainage-browser.json`, `chainage-browser.log`, `chainage-desktop.png`, `chainage-mobile-dark.png`, `chainage-mobile-dark-confirm.png` in the same directory.


### Chainage picker: Backend station origin — 2026-12-10 (baseline 08ee9217)

This correction supersedes the previous entry's calibration-only/no-origin limitation. Shared Normal/Fast Track picker now uses sourced calibration when present, and **stationOriginMeters + geometricOffsetMeters** only when calibration is null/absent. Origin must be an actual finite number; zero is accepted only if explicitly returned. Present but malformed/incomplete calibration never falls back. No synthetic calibration controls are created. Existing metric CRS, current route/version, COMPLETE metadata, sample-only, canonical-length equality, projection ambiguity and form bounds checks remain in force for conversion.

Map display is independent of station conversion: valid WGS84 display geometry or the supported metric centerline remains visible when station metadata is missing/invalid. In that state points cannot produce a confirmed range. Published segment ranges are available in a disclosure and boundary tooltips. Defect geometry, Reporter GPS and Drone reference GPS keep separate provenance labels; unknown Defect position remains unknown. No segment association is required to view the route. Warnings are shortened; manual lateral offsets, explicit confirmation, DTO/payload, submit validation, journal and guards are unchanged.

**LIVE_READ_VERIFIED — PM Kênh Đông Report (HTTPS localhost:3000, actual Backend):**

- Project `6c7a841c-c57d-4270-90f2-42ab7b25d74e`, road `d0fed0ce-b2d8-4fcb-ae58-ffc8cb9b255e` (KENHDONG / Tuyến Kênh Đông), current version `da027d31-cd0b-4aec-9bf6-f6751f7d7d68`.
- GET work-package and confirmed geometry: HTTP 200. Geometry is current, COMPLETE, sampleOnly=false, engineeringSrid=32648; metric LineString has **296 points**. Canonical length and summed metric edges both **1270.2123655391706 m**. Actual **stationOriginMeters=1**. `chainageCalibration` is **absent from the response**, not an invalid calibration object. Geometry hash `17e8c5e9b0f0bcc5c0b97217f3da41333901bc4980581044317d8fdc3ff24072`.
- Fast Track picker opened for a Defect without a matched segment: map, **7 published segments** and Drone GPS **10.946, 106.5036** (reference only) appeared. No precise Defect location was invented.
- Dispatched map route clicks at two displayed route points. Preview showed offset/station pairs approximately 400.867/401.867 m and 801.050/802.050 m. Before confirmation form inputs were empty. Explicit confirmation closed the picker and filled **fromMeters=401.8668571528341**, **toMeters=802.050030125663**; lateral inputs stayed empty. No proposal/package/task mutation was submitted.
- This is live read-only acceptance of Fast Track location assistance, not live submission acceptance. Normal uses the same picker; its integration remains regression/typecheck/source verified, not a separate live Normal-form submission claim. Calibration-present/invalid variants were verified using fixtures because the live route has no calibration.

**FIXTURE_VERIFIED / quality gates:**

- Targeted calculation/scope tests **16/16 PASS**, including null/absent calibration with explicit zero/nonzero/negative origin, absent/null/string/nonfinite origin rejection, invalid calibration despite valid origin, calibration precedence and independent display eligibility. Existing route/version/ambiguity and confirmation validation cases preserved.
- Browser: six scenarios (1440x900 Light calibrated; 390x844 Dark calibrated; origin; missing origin; invalid calibration; Supervisor), zero page exceptions. Valid modes select and confirm; draft/cancel preserve form; manual lateral values persist; project/session changes close old picker. Invalid modes retain the map and disable confirmation. Supervisor has no picker and makes no picker requests. Real MapLibre runs with CDN/tile requests permitted; fixture screenshots are not evidence of live map-tile availability.
- Standard full suite initially **529 PASS / 4 FAIL of 533**: four existing surveyAccessPoint cases used the fixed schedule `2026-12-10T02:00:00Z`, which was already past during this run. Changed only that test fixture to tomorrow relative to execution; no Drone production source or validation changed, no tests removed. Focused picker/context/access-point run then **28/28 PASS**.
- Final standard `node --test --test-reporter=tap tests/*.test.mjs`: **533/533 PASS**, 531 top-level + two nested, zero failed/cancelled/skipped/todo; exit 0. Baseline 529 + four new behavioral tests. No force-exit. Full rerun was justified by the expired-fixture failure.
- Final `npm run build`: **PASS** (tsc -b + Vite, 15.59 s), exit 0; System Lab unset, **LAB_CHUNKS=0**. Existing lazy MapLibre large-chunk warning remains. `git diff --check`: PASS.

Evidence outside production source: `chainage-origin-targeted.tap`, `chainage-origin-full.tap` (initial dated-fixture failures), `chainage-origin-full-final.tap`, `chainage-origin-regression.exit`, `chainage-origin-build.log`, `chainage-origin-build.exit`, `chainage-origin-browser.mjs`, `chainage-origin-browser.json`, `chainage-origin-browser.log`, `chainage-origin-desktop.png`, `chainage-origin-mobile-dark.png`, `chainage-origin-origin.png` under `C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/`. Live values above were read from the existing authenticated PM browser, not substituted fixture responses. No Backend/Mobile changes, live business mutation, new dependency, push, merge or deployment.

### Targeted MapLibre chainage UI + Fast Track Offline P0 — 2026-12-10

Baseline: `f269d97684fa8009106fc4dc8004ca3be3f78de4` (533 tests). Worktree: `C:/Users/Admin/.codex/worktrees/roadguard-hoang-khoa-release/FE_Drone_Web`, branch `integration/hoang-khoa-release`.

**Implementation / scope**

- Shared Normal/Fast Track picker retains the existing RoadGuard MapLibre basemap. It renders published segment geometry in alternating colors, segment sequence labels, boundary circles with real station Km labels, route endpoints, individually labelled selected points, and a highlight following all intermediate metric vertices. Symbol collision handling is retained; zoom changes which labels fit. Km display truncates to whole meters only; calculation/form values retain full precision.
- Explicit start/end modes and clear selection; immediate inline validation rejects reversed/equal selections without replacing prior valid points, swapping endpoints, or imposing an arbitrary minimum length. Only explicit confirmation changes form stations. Lateral offsets, payload, journal and guards are untouched.
- Initial viewport priority: sourced Defect location, same-current-version Crew observed station converted through the trusted reference, then original GPS source, else full route. Crew locations are labelled reference, never promoted to exact Defect geometry. GPS source and route vicinity remain distinct; no synthetic repair range. Crew GETs use existing services and session/project/defect/version scope. Missing/invalid metadata still allows geometry display but blocks station confirmation. Existing CRS, canonical length, current-version, sample-only, calibration/origin and ambiguous-projection fences remain.
- Read all three Backend handoffs at exact SHA `ea3b0d50e4e81a461c9b7680afb375d0ad3f424e`: `deploy/fe-handoff/FAST-TRACK-LATE-CLAIMS.md`, `deploy/fe-handoff/FAST-TRACK-TIME-RECONCILIATION.md`, `planning/development/FT-OFFLINE-P0-BEFORE-EXPIRY.md` via read-only raw GitHub access. Existing list/detail has no receipt-time eligibility filter and therefore retains the new before-expiry received source. No API/DTO, eligibility, decision, journal or official-state changes were necessary.
- Added Vietnamese explanations for `late_claim_source_invalid`, `late_claim_exists`, `late_claim_evidence_time_conflict`, `evidence_pending`, `evidence_version_mismatch`; preserve original error data, code and correlationId. Existing translations for incomplete sources/binding/current-duty/concurrency remain. Existing ACCEPT_RESULT three acknowledgements, REQUEST_SUPPLEMENT, REJECT, CSRF, idempotency, claim strong If-Match, conflict refetch and Supervisor decision prohibition remain. ACCEPTED_RESULT_ONLY stays “Đã chấp nhận kết quả ngoại lệ”, separate from official completion and with all three false flags preserved. No Web batch replay, claim creation, evidence upload, retroactive authority or P1 implementation.

**LIVE_READ_VERIFIED — Kênh Đông, authenticated PM, HTTPS localhost:3000**

- Actual project/road/version and geometry match the preceding station-origin entry: 296 metric vertices, 7 published segments, length `1270.2123655391706`, origin `1`, calibration absent. MapLibre sources contain all 7 segment features and 8 unique boundaries: Km 0+001, 0+201, 0+401, 0+601, 0+801, 1+001, 1+201, 1+271. Endpoint labels combine actual Km with Đầu tuyến/Cuối tuyến.
- Initial center approximately `106.5036116, 10.9460217` correctly focuses original Drone GPS `10.946, 106.5036` as reference. Defect position remains unknown. Full-route inspection then used the same actual map/geometry, not substituted responses.
- Actual map DOM clicks selected start `424.7564740288996 m`; an earlier-route end click produced inline “Điểm cuối phải có lý trình lớn hơn …” while preserving start. Valid end `797.907924250906 m` produced a 117-vertex route highlight. Editing start beyond end produced inline “Điểm đầu phải có lý trình nhỏ hơn …” and preserved both valid values. No live proposal/task mutation was submitted.
- Real basemap visibly loaded in the live image. `chainage-kenhdong-live-ui.jpg` shows actual picker, map, Km, source/selection markers and highlight; `chainage-kenhdong-live-map.png` is a direct canvas capture (excludes DOM markers). Initial whole-page capture timed out in Chrome `Page.captureScreenshot`; bringing the existing tab to front and capturing JPEG succeeded. No app timeout, auth bypass or production change was used to resolve this tooling issue.
- Normal and Fast Track reference the same picker in `CreateProposalModal` and `DefectDetailModal`. Normal integration is source/type/regression verified; a separate live Normal submission and live Crew-observation dataset are **NOT VERIFIED**. No live write was authorized or attempted.

**FIXTURE_VERIFIED / limits**

- Real MapLibre browser fixture: six scenarios (1440x900 Light calibrated, 390x844 Dark calibrated, origin, missing origin, invalid calibration, Supervisor). Reverse/equal/edit/clear, route highlight/labels, confirmation-only form writes, cancel, manual lateral values, project/session changes and missing-metadata fences passed; zero page exceptions. Supervisor has no picker or picker GETs. These are fixture assertions, not live Backend E2E. Very-close endpoints are tested numerically at `500.00000001 > 500`; no arbitrary minimum is added.
- Late Claim fixture: ACCEPT_RESULT with all three independent acknowledgements, REQUEST_SUPPLEMENT, REJECT, duplicate-click single POST, exact payload/CSRF/UUID key/claim If-Match, authoritative detail GET, conflict fresh GET with retained draft and no automatic replay, Fast Track task entry and Supervisor read-only decision UI. NORMAL task correctly has no Fast Track Late Claim panel or requests. The initial old runner wrongly waited for that panel on NORMAL and timed out; source condition explicitly limits it to FastTrack/CONDITIONAL_FT. Corrected only the external runner expectation and checked the absence; production behavior was preserved.
- P0 fixture represents batch received before expiry, BEFORE verified after expiry, assessment ACK, START conflict/not activated with durableAcknowledgment=false, FINISH pending dependency, followed by claim PENDING_PM / ACCEPTED_RESULT_ONLY readback. The Web only consumes claim endpoints: **the Backend/Mobile sync sequence is not executed or proven by this fixture**. A real eligible Crew claim and authorized mutation fixture are required for live P0 E2E. Existing evidence/history paths are retained; real AFTER imagery on such a P0 claim remains **NOT VERIFIED**.

**Final quality gates**

- Targeted map/context/source/execution-time/Late Claim tests: **32/32 PASS**.
- Final standard command, once after source/test edits: `node --test --test-reporter=tap tests/*.test.mjs` -> **540/540 PASS**, 538 top-level plus two nested; zero failed/cancelled/skipped/todo, exit 0. Baseline 533 + four geometry/selection tests + three Late Claim tests. No removed tests or force-exit.
- `npm run build` (TypeScript + production Vite): **PASS**, exit 0; Vite 36.80s. `VITE_ENABLE_SYSTEM_LAB` unset, **LAB_CHUNKS=0**. Existing MapLibre chunk-size warning remains. `git diff --check`: PASS.
- All temporary runners, logs, fixtures and screenshots remain outside production source in `C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/`: `chainage-ui-browser.json`, `chainage-ui-desktop.png`, `chainage-ui-mobile-dark.png`, `chainage-p0-browser/`, `chainage-p0-browser-final.log`, `chainage-p0-full.tap`, `chainage-p0-full.exit`, `chainage-p0-build.log`, `chainage-p0-build.exit`, live images above.
- No Backend/Mobile/RP3/RP4 changes, live business mutation, new dependency, push, merge or deployment. Backend eligibility and transport were not re-audited.
