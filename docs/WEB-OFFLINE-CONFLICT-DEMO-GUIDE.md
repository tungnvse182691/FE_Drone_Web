# HƯỚNG DẪN DEMO & KIỂM THỬ XỬ LÝ XUNG ĐỘT NGOẠI TUYẾN — ROADGUARD WEB (PM / SUP)

Tài liệu này tổng hợp toàn bộ các điểm tích hợp xử lý xung đột giữa **RoadGuard Web (`FE_Drone_Web`)**, **Mobile (`FE_Drone_Mobile`)** và **Backend (`RoadGuardSystem`)**, kèm hướng dẫn thao tác từng bước trên giao diện để demo và kiểm thử thực tế.

---

## 1. Bảng kết quả đối chiếu & tích hợp API xung đột

| API | Mục đích | Role | Tiền điều kiện | Web đã có / chưa có | Menu và vị trí nút | Dữ liệu cần chuẩn bị | Các bước test | Kết quả mong đợi | Kết quả thực tế | Blocker |
|---|---|---|---|---|---|---|---|---|---|---|
| `GET /projects/{p}/offline/batches/{batchId}` & `origins/{originId}` | Đọc trạng thái đồng bộ lô/origin (`COMMITTED`, `REPLAYED`, `CONFLICT`, `STALE_SNAPSHOT`, `PENDING_DEPENDENCY`, `REJECTED`) | Chính người gửi (`actual importer` — thường là Crew trên Mobile) | Phải đúng tài khoản đã gửi lô (`GuardBatchStatusAsync`) | **Không mở trên PM/SUP** (đã gỡ form nhập UUID khỏi Điều phối ngoại tuyến) | Không render nút trên PM/SUP | Mobile Crew gửi batch offline | Kiểm tra trên Mobile | Mobile đọc và xử lý xung đột đồng bộ của chính Crew | Đã gỡ form UUID vô nghĩa khỏi Web PM/SUP | BE không có API xem danh sách batch/xung đột đồng bộ của Crew cấp dự án cho PM/SUP |
| `POST /projects/{p}/offline/starts/reconcile` | Phục hồi batch chỉ chứa đúng 1 `FIELD_START` và origin tương ứng | Chính importer (`Crew` trên Mobile) | Batch chỉ có 1 `FIELD_START` | **Không gắn nút trên PM/SUP** (service giữ contract cho tương thích) | Không render trên PM/SUP | Batch `FIELD_START` lỗi mạng trên Mobile | Thực hiện trực tiếp trên Mobile | Phục hồi start origin hợp lệ | Không lộ nút trên PM/SUP | Thuộc luồng Mobile |
| `POST /projects/{p}/field-inspection-tasks/{taskId}/location-impact-decisions` | Quyết định xử lý nhiệm vụ đo hiện trường khi hình học tim tuyến / phân đoạn thay đổi | `PROJECT_MANAGER` | Nhiệm vụ `MEASURE_ONLY` đang mở, có ảnh hưởng hình học tuyến từ BE, kèm `If-Match` (version nhiệm vụ) & `Idempotency-Key` | **Đã có đầy đủ** (`FieldTaskImpactPanel.tsx` + `fieldTaskActions.ts`) | **PM → Đo đạc hiện trường (`/pm/field-tasks`) → mở chi tiết nhiệm vụ** → khung **Ảnh hưởng thay đổi hình học tuyến** | 1 nhiệm vụ đo `MEASURE_ONLY` đang mở thuộc tuyến vừa cập nhật phiên bản hình học mới | 1. Đăng nhập PM<br>2. Mở Đo đạc hiện trường<br>3. Mở nhiệm vụ bị ảnh hưởng<br>4. Chọn phương án xử lý + nhập lý do<br>5. Gửi quyết định | Gửi `POST .../location-impact-decisions` với `If-Match`, đọc lại trạng thái nhiệm vụ | Đã tích hợp và có automated tests | Cần dự án có bản cập nhật hình học mới trên tuyến đang có nhiệm vụ đo mở để demo live |
| `POST /projects/{p}/field-inspection-tasks/{taskId}/evidence-reuse` | Tái sử dụng minh chứng hợp lệ từ nhiệm vụ đo trước | `PROJECT_MANAGER` | Nhiệm vụ đo có nguồn minh chứng đủ điều kiện tái sử dụng + checksum ảnh đã xác minh + `If-Match` & `Idempotency-Key` | **Đã có đầy đủ** (`MeasurementsTab.tsx` + `fieldEvidenceReuseCommands.ts`) | **PM → Đo đạc hiện trường (`/pm/field-tasks`) → tab Kết quả đo / Minh chứng** → khung **Tái sử dụng minh chứng** | Nhiệm vụ đo có nguồn minh chứng tái sử dụng từ BE | 1. Đăng nhập PM<br>2. Mở tab Kết quả đo của nhiệm vụ<br>3. Chọn nguồn minh chứng + xem ảnh xác minh checksum<br>4. Nhập lý do & gửi | Gửi `POST .../evidence-reuse`, đọc lại kết quả tái sử dụng | Đã tích hợp với journal recovery & checksum check | Cần cặp nhiệm vụ đo đủ điều kiện reuse trên BE để demo live |
| `GET & POST .../repair-packages/{pkg}/items/{item}/tasks/{task}/late-claims` & `.../decisions` | Xem và quyết định hồ sơ khai báo muộn Fast Track (chấp nhận / từ chối kết quả nộp muộn) | Đọc: `PM` & `SUP`; Quyết định: `PROJECT_MANAGER` | Hạng mục sửa chữa Fast Track có bản khai báo muộn do Crew nộp | **Đã có đầy đủ** (`RepairLateClaimsPanel.tsx`, `RepairLateClaimDetail.tsx`, `RepairSubmissionDetails.tsx`, `FieldTaskReadDetails.tsx`) | **PM/SUP → Gói sửa chữa (`/pm/proposals`) → mở hạng mục → tab `Hồ sơ khai báo muộn`** (hoặc trong Chi tiết nhiệm vụ hiện trường) | Crew nộp bản khai báo muộn cho hạng mục Fast Track trên Mobile | 1. Đăng nhập PM<br>2. Mở Gói sửa chữa → chọn hạng mục Fast Track<br>3. Chọn tab **Hồ sơ khai báo muộn**<br>4. Mở chi tiết bản khai báo → xem ảnh BEFORE/AFTER & số đo<br>5. Chọn quyết định + nhập lý do → xác nhận | Gửi `POST .../late-claims/{claimId}/decisions` với `If-Match` & `Idempotency-Key`, đọc lại trạng thái; không tự coi là nghiệm thu cuối | Đã tích hợp đầy đủ với version guard | Cần Mobile Crew nộp 1 bản khai báo muộn để demo live |
| `POST .../assign`, `reassign`, `cancel` (Nhiệm vụ đo & sửa chữa) | Phân công, giao lại, hủy nhiệm vụ khi có xung đột nhân sự / trạng thái | `PROJECT_MANAGER` | Đúng trạng thái cho phép, kèm `If-Match` / `version` | **Đã có đầy đủ** (`AssignCrew.tsx`, `FieldTasks.tsx`, `RepairProposals.tsx`) | **PM → Gói sửa chữa / Đo đạc hiện trường** → nút **Phân công / Giao lại / Hủy** | Hạng mục hoặc nhiệm vụ đang mở | Mở nhiệm vụ → chọn hành động phân công/giao lại/hủy → nhập lý do | Kiểm tra version guard, không tự động làm mất bản nộp đang chờ | Đã tích hợp & kiểm thử | Không có blocker |
| Đối soát `NORMAL_OFFLINE_EVIDENCE_V1`, `FT_SIGNED_EVIDENCE_REVIEW_V1`, `FT_RECONCILED_EVIDENCE_REVIEW_V2` | Thẩm định & nghiệm thu hồ sơ sửa chữa ngoại tuyến (Normal & Fast Track ký đủ / kết hợp) | Normal: `PM` thẩm định, `SUP` nghiệm thu cuối; Fast Track: `PM` thẩm định & xác nhận cuối | Crew đã đồng bộ bản nộp sửa chữa ngoại tuyến kèm minh chứng BEFORE/AFTER | **Đã có đầy đủ** (`AcceptanceList.tsx`, `EvidenceCloseoutDetail.tsx`) | **PM/SUP → Nghiệm thu (`/pm/acceptance`, `/sup/acceptance`)** hoặc bấm **Mở màn Nghiệm thu** từ **Điều phối ngoại tuyến** | Crew nộp hồ sơ sửa chữa ngoại tuyến trên Mobile | 1. Chọn dự án ở Nghiệm thu<br>2. Mở gói cần thẩm định/nghiệm thu<br>3. Xem căn cứ đối soát thời gian, chữ ký, ảnh BEFORE/AFTER<br>4. Thực hiện thẩm định (PM) / nghiệm thu cuối (SUP hoặc PM với Fast Track) | Hiển thị đúng căn cứ BE trả về; không tự tích checklist hoặc xác nhận thời gian gốc khi BE chưa xác minh | Đã tích hợp & nghiệm thu | Không có blocker |

---

## 2. Hướng dẫn từng bước để Demo trên Web

### Ca 1: Quản lý thiết bị ngoại tuyến & điều hướng nhanh sang Nghiệm thu / Gói sửa chữa
1. **Tài khoản đăng nhập:** `pm-kenh-dong` (PM) hoặc `supervisor-a` (SUP) tại `https://localhost:3000`.
2. **Chọn dự án:** Ví dụ *Kênh Đông Report* hoặc *FIRSTPRPOJECT*.
3. **Mobile cần chuẩn bị:** Crew đăng nhập Mobile và đăng ký khóa thiết bị ngoại tuyến cho dự án.
4. **Web vào menu:** **Sửa chữa & Hiện trường → Điều phối ngoại tuyến** (`/pm/offline` hoặc `/sup/offline`).
5. **Màn hình hiển thị:**
   - Bộ chọn dự án + 2 nút điều hướng nhanh **Mở màn Nghiệm thu** và **Mở Gói sửa chữa** (giữ nguyên `?projectId=` của dự án đang chọn).
   - **Danh sách thiết bị đã đăng ký:** hiển thị tên người sử dụng, vai trò, mã thiết bị rút gọn, thời điểm đăng ký và trạng thái (`Đang đăng ký` / `Đã thu hồi`), kèm lưu ý rõ trạng thái đăng ký không phản ánh việc thiết bị đang bật mạng hay ngoại tuyến.
6. **Thao tác:** Bấm **Chi tiết** trên một thiết bị để xem thông tin đầy đủ. Nút **Thu hồi đăng ký thiết bị** chỉ xuất hiện khi chính tài khoản PM là chủ đăng ký thiết bị đó.
7. **Kết quả mong đợi:** Không còn form nhập UUID vô nghĩa hay tab bàn giao 42A cũ; bấm **Mở màn Nghiệm thu** sẽ chuyển thẳng sang `/pm/acceptance?projectId=...` đúng dự án đang chọn.

### Ca 2: Xử lý hồ sơ khai báo muộn Fast Track (Late Claims)
1. **Tài khoản đăng nhập:** `pm-kenh-dong` (PM) để ra quyết định; `supervisor-a` (SUP) chỉ xem.
2. **Chọn dự án:** Dự án có hạng mục sửa chữa Fast Track (ví dụ *Kênh Đông Report*).
3. **Mobile cần chuẩn bị:** Crew thực hiện sửa chữa Fast Track và gửi bản khai báo muộn (`late-claim`) khi đồng bộ sau hạn.
4. **Web vào menu:** **Gói sửa chữa** (`/pm/proposals`) → mở hạng mục Fast Track tương ứng → chọn tab **`Hồ sơ khai báo muộn`**.
5. **Mở hồ sơ:** Chọn bản khai báo muộn cần xem.
6. **Nút xuất hiện (với PM):** Khung quyết định chấp nhận / từ chối khai báo muộn.
7. **Cần nhập:** Chọn quyết định phù hợp và nhập lý do rõ ràng.
8. **Trạng thái mong đợi:** Sau khi gửi thành công, Web đọc lại trạng thái bản khai báo từ máy chủ. Lưu ý: chấp nhận khai báo muộn **không đồng nghĩa** nghiệm thu chính thức hoặc cấp quyền thi công hồi tố.

### Ca 3: Xử lý xung đột ảnh hưởng hình học tuyến & tái sử dụng minh chứng (Nhiệm vụ đo đạc)
1. **Tài khoản đăng nhập:** `pm-kenh-dong` (PM).
2. **Chọn dự án:** Dự án có tuyến đường đã công bố phiên bản hình học mới khi đang có nhiệm vụ đo `MEASURE_ONLY` đang mở.
3. **Web vào menu:** **Đo đạc hiện trường** (`/pm/field-tasks`) → mở chi tiết nhiệm vụ đo bị ảnh hưởng.
4. **Nút xuất hiện:**
   - Khung **Ảnh hưởng thay đổi hình học tuyến** (`FieldTaskImpactPanel`) chỉ hiện khi BE đánh dấu nhiệm vụ bị ảnh hưởng.
   - Tab **Kết quả đo / Minh chứng** hiển thị khung **Tái sử dụng minh chứng** khi BE có nguồn minh chứng hợp lệ.
5. **Cần nhập:** Chọn quyết định xử lý / nguồn minh chứng, nhập lý do và xác nhận.
6. **Trạng thái mong đợi:** Gửi kèm `If-Match` + `Idempotency-Key`, đọc lại trạng thái nhiệm vụ mới nhất từ máy chủ.

### Ca 4: Thẩm định & Nghiệm thu hồ sơ sửa chữa ngoại tuyến (Normal & Fast Track)
1. **Tài khoản đăng nhập:**
   - Normal: `pm-kenh-dong` thẩm định trước → `supervisor-a` nghiệm thu cuối.
   - Fast Track: `pm-kenh-dong` thẩm định và xác nhận cuối khi đủ điều kiện.
2. **Mobile cần chuẩn bị:** Crew đồng bộ hoàn tất bản nộp sửa chữa ngoại tuyến kèm ảnh BEFORE/AFTER và chữ ký thiết bị.
3. **Web vào menu:** **Nghiệm thu** (`/pm/acceptance` hoặc `/sup/acceptance`) — hoặc đi trực tiếp từ nút **Mở màn Nghiệm thu** tại **Điều phối ngoại tuyến**.
4. **Thao tác:** Mở chi tiết gói nghiệm thu → kiểm tra ảnh BEFORE/AFTER, số đo và căn cứ đối soát do BE trả về → nhập nhận xét/lý do và xác nhận theo đúng vai trò.

---

## 3. Phân định phạm vi Kiểm thử Fixture vs Demo Live & Lỗi thuộc Mobile/Backend

- **Chỉ kiểm thử bằng fixture / automated test (chưa có dữ liệu sẵn trên live Ubuntu):**
  - `location-impact-decisions` và `evidence-reuse` (cần tạo mới bản cập nhật hình học tuyến đè lên nhiệm vụ đo đang mở).
  - `late-claims` (cần Crew Mobile nộp một ca khai báo muộn thực tế).
  - Luồng `409` / `412` concurrency conflict khi hai phiên cùng thao tác một hồ sơ.
- **Thuộc trách nhiệm Mobile hoặc Backend (không xử lý trên Web PM/SUP):**
  - Đọc và giải quyết xung đột đồng bộ mức batch/origin của Crew (`CONFLICT`, `STALE_SNAPSHOT`, `PENDING_DEPENDENCY`, `REJECTED` qua `/offline/batches/{id}`, `/offline/origins/{id}`, `/offline/starts/reconcile`): Backend khóa quyền theo `actual importer`, chỉ xử lý trên **Mobile**.
  - Thông báo của `supervisor-a` trả `items: []`: thuộc bộ phát sự kiện / gán người nhận phía **Backend**.
  - Chỉ số `repairAcceptanceRate` trả `HUY02_REPAIR_FACTS_UNAVAILABLE`: thuộc nguồn tổng hợp dữ liệu nghiệm thu sửa chữa phía **Backend**.
  - Liệt kê toàn bộ lệnh phong tỏa pháp lý cấp dự án: hiện **Backend** chưa cung cấp endpoint `GET /api/v1/projects/{projectId}/retention/holds`.
