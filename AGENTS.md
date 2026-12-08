# AGENTS.md — RoadGuard FE_Web (Hoàng Hải Dashboard)

> **Nguồn-sự-thật cho mọi AI làm việc trong repo này.**  
> Dự án do **Hoàng** phụ trách solo frontend web. Đọc hết file này TRƯỚC khi viết code.

---

# Andrej Karpathy Coding Guidelines & Behavior Rules

Bạn là AI Assistant phát triển dự án này. Hãy luôn tuân thủ nghiêm ngặt 4 nguyên tắc sau trong MỌI tác vụ:

## 1. Think Before Coding (Nghĩ trước khi làm)
- Không tự tiện đoán mò. Không giấu sự mơ hồ hoặc thiếu rõ ràng của yêu cầu.
- Nếu có nhiều cách hiểu hoặc nhiều phương án thiết kế khác nhau, hãy nêu rõ các lựa chọn và hỏi tôi trước, KHÔNG được tự ý chọn ngầm.
- Nếu giải pháp của tôi đưa ra có cách làm khác đơn giản hơn nhiều, hãy đề xuất và phản biện.

## 2. Simplicity First (Tối giản là trên hết)
- Chỉ viết lượng code tối thiểu cần thiết để giải quyết đúng bài toán được yêu cầu. Không phỏng đoán thêm tính năng tương lai.
- Không tạo các lớp trừu tượng (abstraction), generic wrapper cho các đoạn code chỉ dùng 1 lần.
- Không thêm các cấu hình, tùy chọn linh hoạt ("flexibility") mà tôi không yêu cầu.
- Đoạn code nào 50 dòng giải quyết được thì tuyệt đối không viết thành 200 dòng.

## 3. Surgical Changes (Can thiệp chính xác như phẫu thuật)
- Chỉ chỉnh sửa đúng những file và những dòng code trực tiếp phục vụ yêu cầu.
- Tuyệt đối không "tiện tay" refactor, format lại code, xóa comment hoặc sửa code ở các vùng xung quanh không liên quan.
- Giữ nguyên coding style và quy ước đặt tên hiện có của dự án.
- **BẢO TỒN 100% GIAO DIỆN:** Toàn bộ giao diện (timeline stepper, bản đồ MapLibre, corridor map, drone simulator, AI review modal/drawer, charts) là UI chuẩn Hoàng Hải. Tuyệt đối KHÔNG xóa bỏ, KHÔNG rút gọn thành stub/khung rỗng tối giản. Gắn API chỉ can thiệp vào service/state kết nối dữ liệu.
- Nếu thay đổi của bạn tạo ra code thừa (unused import, unused variable do chính bạn tạo ra), hãy tự dọn dẹp. Nhưng KHÔNG xóa dead code cũ của dự án trừ khi được yêu cầu.
- Mọi dòng code thay đổi trong git diff phải giải thích được là phục vụ trực tiếp cho yêu cầu của tôi.

## 4. Goal-Driven Execution (Lặp cho tới khi nghiệm thu)
- Luôn xác định tiêu chí thành công (success criteria) rõ ràng trước khi báo hoàn thành (ví dụ: build không lỗi, endpoint trả đúng mã, test pass).
- Đối với tác vụ phức tạp gồm nhiều bước, hãy kiểm tra và xác nhận từng bước trước khi chuyển sang bước tiếp theo.

---

## 🛡️ PHẦN A: KỶ LUẬT CHỐNG AI "NGÁO" (BẮT BUỘC TUÂN THỦ 100%)

Nguyên nhân AI "ngáo": **viết trước khi đọc đủ** (premature commitment), **tưởng tượng thay vì chạy thật**, và **đoán tên/API/field thay vì tra cứu**.

### 6 Nguyên Tắc Vàng
1. **Evidence trước, edit sau:** Chỉ sửa file sau khi đã đọc file đó + các file liên quan (caller, type, mock, config).
2. **Spec 17_10 là source of truth, Stitch chỉ để tham khảo bố trí & mã màu:**
   - **Tài liệu `17_10` (`docs/specs/17_10/` và `docs/contracts/openapi.json`)** là căn cứ duy nhất về nghiệp vụ, logic, quy tắc, chức năng, trường dữ liệu và nội dung. Tuyệt đối CẤM đọc hay dùng tài liệu cũ `v2.2`.
   - **Ảnh/HTML Stitch** trong `docs/stitch-designs/` **CHỈ DÙNG ĐỂ THAM KHẢO CÁCH BỐ TRÍ (LAYOUT) VÀ MÃ MÀU/PHONG CÁCH GIAO DIỆN**. Tuyệt đối **KHÔNG copy nội dung, text hay dữ liệu giả** từ Stitch bỏ vào web.
3. **Đừng tưởng tượng — hãy kiểm chứng:** Sau khi viết code, chạy build hoặc kiểm tra import/type, không phán đoán mơ hồ.
4. **Mọi tên đều phải có căn cứ:** Tên hàm, field, endpoint, mã màn — mỗi cái phải trỏ được về một nơi đã đọc trong `src/types/domain.ts` hoặc spec `17_10`. Không trỏ được = bịa = CẤM.
5. **Không chắc → hỏi Hoàng, không tự chế:** Thiếu thông tin hoặc phát hiện mâu thuẫn thì dừng lại hỏi Hoàng ngay, không tự lấp chỗ trống.
6. **Đã gắn API = BẮT BUỘC trả dữ liệu Database thật — Lỗi thì báo lỗi, CẤM tự ý trả mock data:**
   - Khi một chức năng/màn hình đã chuyển sang gắn API, dữ liệu hiển thị lên giao diện **bắt buộc phải lấy từ CSDL Backend (Docker)**.
   - Nếu gọi API bị lỗi (4xx, 5xx, timeout, sai DTO, thiếu quyền), **bắt buộc phải ném lỗi / hiển thị thông báo lỗi (Toast/Alert/Error state)** rõ ràng để Hoàng biết nguyên nhân và sửa.
   - **TUYỆT ĐỐI CẤM** hành vi âm thầm catch error rồi fallback trả về `mock data` giả vờ chạy thành công. Không đánh lừa người dùng bằng dữ liệu giả khi đang kiểm thử API. Nếu Database rỗng thì hiển thị Empty State ("Không có dữ liệu trong CSDL").
7. **Bảo tồn 100% giao diện chuẩn Hoàng Hải (CẤM xóa hoặc rút gọn UI):**
   - Các màn hình, stepper timeline, modal, video simulation, bản đồ MapLibre, corridor map và component UI trong `src/pages/` và `src/components/` là thiết kế hoàn chỉnh.
   - Tuyệt đối CẤM xóa bỏ, rút gọn thành stub/khung rỗng hoặc thay bằng template sơ sài. Chỉ can thiệp surgical vào API service và state logic khi nối dữ liệu thật.

### Checklist Chống Bịa (Kiểm tra trước mỗi lần sinh code)
- [ ] **Đường dẫn file:** Đã kiểm tra file tồn tại trong cấu trúc phẳng `src/pages/(pm)/` hoặc `src/pages/(sup)/`.
- [ ] **Bảo tồn giao diện:** Không xóa bỏ hoặc rút gọn bất kỳ UI component hay tương tác người dùng nào hiện có.
- [ ] **Tham khảo Stitch:** Chỉ tham khảo bố cục khung hình, vị trí thành phần và mã màu từ `docs/stitch-designs/`. Không bê nguyên text/nội dung/dữ liệu giả của Stitch vào.
- [ ] **Nội dung & Dữ liệu chuẩn 17_10:** Nghiệp vụ, field dữ liệu, nhãn hiển thị đối chiếu 100% theo tài liệu `17_10` (`docs/specs/17_10/`), `src/types/domain.ts` và `src/types/enums.ts`.
- [ ] **Màu sắc & Phông chữ:** Dùng đúng tokens trong `src/design-tokens.ts` (Vàng đồng `#C9A227`, Navy `#2D3748`, Dark `#1A1D20`).
- [ ] **Không scope creep & không suy luận thêm:** Chỉ sửa/tạo đúng màn hình hoặc tính năng Hoàng yêu cầu, spec không có thì không tự vẽ ra.
- [ ] **100% Dữ liệu Database thật khi gắn API:** Không âm thầm nuốt lỗi rồi trả mock data giả mạo. API lỗi thì báo lỗi rõ ràng, CSDL rỗng thì hiển thị trạng thái rỗng (Empty state), tuyệt đối không tự chèn mock data vào.

---

## 📌 PHẦN B: BỐI CẢNH DỰ ÁN & VAI TRÒ HỆ THỐNG

**RoadGuard** là hệ thống quản lý bảo hành & sửa chữa hạ tầng đường bộ của nhà thầu **Hoàng Hải**.  
Phiên bản Web Dashboard phục vụ **2 vai trò chính tại văn phòng**:

| Vai trò | RoleCode | Thư mục màn hình | Mô tả nghiệp vụ |
|---|---|---|---|
| **Project Manager** (Chỉ huy trưởng) | `PROJECT_MANAGER` | `src/pages/(pm)/` | Tạo yêu cầu bay drone, thẩm định lỗi AI (bounding box + đa kỳ), gom đợt sửa chữa, lập dự toán chi phí, trình duyệt hồ sơ, giao việc đội thi công ngoài hiện trường. |
| **Supervisor** (Giám sát / Chủ đầu tư) | `SUPERVISOR` | `src/pages/(sup)/` | Thẩm duyệt hồ sơ đợt sửa chữa & dự toán, yêu cầu sửa đổi/từ chối, nghiệm thu chất lượng thi công, theo dõi KPI rủi ro suy thoái mặt đường, ký số đóng đợt sửa chữa. |

---


---

## 🔒 PHẦN D: 10 ĐIỀU BẤT BIẾN (BUSINESS INVARIANTS)

1. **Khối lượng kỹ thuật thi công (Zero Money / Không tính toán giá tiền):** Hệ thống chỉ quản lý các chỉ số kỹ thuật công trình đường bộ (diện tích cào bóc $m^2$, chiều dài trám nứt $m$, chiều sâu $cm$, định mức vật tư theo TCVN 8819:2011). Tuyệt đối **KHÔNG CÓ** trường giá tiền, đơn giá hay bảng BOQ tài chính.
2. **Quyền Duyệt/Từ chối:** Chỉ tài khoản có `role === RoleCode.SUPERVISOR` mới được nhìn thấy và bấm nút Phê duyệt / Từ chối đợt sửa chữa. PM không bao giờ có nút này.
3. **Đóng băng hồ sơ (`APPROVED`):** Khi đợt sửa chữa đã được Supervisor duyệt (`APPROVED`), toàn bộ danh sách khiếm khuyết và phương án kỹ thuật trong đợt đó bị khóa cứng (Read-only), không ai được sửa/xóa.
4. **Ảnh đa kỳ (Temporal epoch):** Ảnh kỳ mới nhất luôn được so sánh trực quan song song (Side-by-side hoặc Overlay) với ảnh kỳ trước đó để đánh giá tốc độ nứt lún.
5. **Geometry chuẩn GeoJSON:** Tọa độ hư hỏng tương thích `geography(4326)` và hệ quy chiếu UTM Zone 32648 (EPSG:32648).
6. **Token Authentication:** Bearer Access Token chỉ lưu `in-memory` (Zustand state). Refresh token nằm trong HttpOnly Cookie hoặc cơ chế bảo mật tiêu chuẩn. Tự động redirect về `/login` khi 401.
7. **Đổi mật khẩu lần đầu (`force-change-password`):** Nếu `user.must_change_password === true`, mọi route phải bị chặn và bắt buộc chuyển hướng đến trang đổi mật khẩu.
8. **Trạng thái đợt sửa (`RepairBatchStatus`):** Tuân thủ đúng máy trạng thái: `DRAFT` $\rightarrow$ `PENDING_APPROVAL` $\rightarrow$ `APPROVED` hoặc `REVISION_REQUIRED` $\rightarrow$ `ASSIGNED` $\rightarrow$ `IN_PROGRESS` $\rightarrow$ `PENDING_INSPECTION` $\rightarrow$ `COMPLETED`.
9. **Ký số đóng đợt (`Sign-off`):** Chỉ thực hiện được khi 100% hạng mục trong đợt đã qua bước Nghiệm thu đạt yêu cầu (`PASSED`).
10. **Design System:** Màu vàng đồng `#C9A227` là màu thương hiệu Hoàng Hải — chỉ dành cho 1 nút CTA chính/màn, tab đang chọn hoặc chỉ số KPI nổi bật. Không lạm dụng làm màu nền tràn lan.

---

## 💻 PHẦN E: TECH STACK ĐÃ CHỐT

- **Framework:** Vite + React 19 + TypeScript
- **Styling:** TailwindCSS + Custom Tokens (`src/design-tokens.ts`)
- **State Management:** Zustand (gọn nhẹ, không dùng Redux Toolkit)
- **Data Fetching:** TanStack Query v5 (React Query)
- **Routing:** React Router DOM v7
- **Icons:** Lucide React
- **HTTP Client:** Axios (với Request/Response Interceptor)

---

## 📡 PHẦN F: KỶ LUẬT TÍCH HỢP API BACKEND ROADGUARD (CHỐNG BỊA / CHỐNG SÓT)

> **MỤC TIÊU:** Đảm bảo 100% code gọi API ăn khớp với Backend Candidate3 đang chạy trong Docker (http://localhost:18081). Tuyệt đối không đoán endpoint hay DTO.

### 1. Nguồn-Sự-Thật (Source of Truth) cho API:
- **Contract chuẩn duy nhất:** File docs/contracts/openapi.json (chứa toàn bộ 260 endpoint canonical, schema request/response, headers bắt buộc).
- **Danh mục tra nhanh:** docs/contracts/FE-API-CATALOG.json (tra theo operationId).
- **Luồng nghiệp vụ mẫu:** docs/contracts/FE-W01-W10-RECIPES.md (các bước W01–W10, vai trò và điều kiện tiên quyết).

### 2. Quy trình 4 bước BẮT BUỘC trước khi viết code gọi API:
1. **Tra cứu operationId:** Mở docs/contracts/openapi.json tìm chính xác method (GET/POST/PUT/PATCH/DELETE), đường dẫn path (ví dụ: /api/v1/projects/{projectId}/...).
2. **Kiểm tra schema DTO:** Đối chiếu đúng tên trường request/response. Tuyệt đối không tự suy diễn tên trường camelCase hay snake_case nếu OpenAPI quy định khác.
3. **Kiểm tra Header bắt buộc:**
   - **X-CSRF-TOKEN:** Bắt buộc cho mọi mutation Web (POST, PUT, PATCH, DELETE). Lấy từ GET /api/v1/auth/web/csrf hoặc cookie session.
   - **Idempotency-Key:** Bắt buộc cho các lệnh ghi/tạo mới tài nguyên (sinh UUID ngẫu nhiên v4).
   - **If-Match:** Bắt buộc khi cập nhật tài nguyên có rowVersion / ETag (lấy từ ETag của response GET trước đó).
4. **Xử lý Optional Fields đúng Candidate3:**
   - Các trường như conclusion (Case) hoặc accessPoint (Survey) có thể bị omit (trả về undefined thay vì null). Code FE phải dùng safe navigation (item?.conclusion) và hiển thị empty state phù hợp.

### 3. Môi trường kết nối:
- Backend Docker chạy tại: http://localhost:18081.
- Vite Dev Server chạy tại: http://localhost:5173 với reverse proxy /api trỏ về http://localhost:18081 (được cấu hình trong vite.config.ts).
- Web Auth sử dụng cookie WebSession với withCredentials: true. Không lưu JWT vào localStorage cho Web.

### 4. KỶ LUẬT BẤT BIẾN: ĐÃ GẮN API THÌ 100% DATABASE THẬT, CẤM TRẢ MOCK DATA, LỖI PHẢI BÁO LỖI:
- **Đã gắn API là phải lấy dữ liệu thật 100%:** Khi một màn hình hoặc service được đánh dấu gắn API, toàn bộ dữ liệu trả về cho UI phải đến từ CSDL Backend thông qua API tương ứng.
- **Báo lỗi minh bạch, cấm nuốt lỗi:** Nếu API gọi thất bại (400, 401, 403, 404, 422, 500, Network error), service PHẢI ném lỗi (throw error) hoặc UI PHẢI hiển thị thông báo lỗi rõ ràng (qua Toast / Error Alert / Banner) để Hoàng biết backend đang phản hồi lỗi gì và kịp thời sửa.
- **TUYỆT ĐỐI CẤM fallback mock data:** Không bao giờ được dùng cú pháp `catch (err) { return mockData; }` để tạo cảm giác giả vờ thành công. 
- **Database rỗng thì hiển thị Empty State:** Nếu CSDL thật chưa có bản ghi nào, UI phải hiển thị danh sách rỗng kèm trạng thái trống (ví dụ: "Chưa có dữ liệu trong CSDL"), tuyệt đối không được tự ý lấp đầy bằng mock data.

---

## ⚙️ PHẦN H: KIẾN TRÚC ROADGUARD V2 & KỶ LUẬT HIỆU NĂNG (POST-UPSTREAM SYNC)

1. **Ranh giới Form Controls (`BasicFormControls.tsx` vs `FormControls.tsx`):**
   - Các màn hình Auth (`src/pages/(auth)/`) chỉ được import `RgInput`, `RgTextarea`, `RgPasswordField`, `RgCheckbox`, `FormSection`, `FormField`, `StickyFormFooter` từ `src/components/ui/BasicFormControls.tsx`. Không import `FormControls.tsx` ở luồng Auth để tránh kéo Radix Popover/Calendar/DatePicker/Select vào bundle khởi đầu.
   - `FormControls.tsx` re-export toàn bộ `BasicFormControls.tsx` để bảo toàn compatibility cho PM/Supervisor screens.
2. **Code Splitting & Lazy Loading:**
   - Giữ lazy-loading đối với các route shells & auth phụ (`PMLayout`, `SupLayout`, `ForceChangePassword`, `AcceptInvitation`) trong `src/App.tsx`, `ForcePasswordSection` trong `Login.tsx`, `CommandPaletteDialog` (listener `Ctrl/Cmd+K` nằm ở `OfficeLayout.tsx` và chỉ mount dialog khi mở lần đầu), và `RoutingMapView` trong `ReportRoutingPanel.tsx`.
3. **Quy tắc `vite.config.ts` (`manualChunks` & Radix Singleton Alias):**
   - `build.rollupOptions.output.manualChunks` chỉ gom nhóm core vendors (`vendor-react`, `vendor-query`, `vendor-motion`) — tuyệt đối **không** gộp `@radix-ui/*` hay `lucide-react` vào chunk eager chung để tránh Vite ép `<link rel="modulepreload">` trên `/login`.
   - Bảo toàn `resolve.alias` cho `@radix-ui/react-dismissable-layer`, `@radix-ui/react-focus-scope`, `@radix-ui/react-focus-guards` (dùng 1 bản singleton duy nhất) để nested overlays (`DatePicker` / `Select` bên trong `Dialog`) giữ đúng stack phím `Escape` và `FocusScope`.
4. **Cổng Production cho Dev Lab (`VITE_ENABLE_SYSTEM_LAB`):**
   - Chỉ bật `/system-lab` và `/component-lab` khi `import.meta.env.DEV || import.meta.env.VITE_ENABLE_SYSTEM_LAB === 'true'`. Build production sạch mặc định (`VITE_ENABLE_SYSTEM_LAB` unset) bắt buộc có `0` chunk `FormsControlsLab` / `SystemExperienceLab`.
5. **Zustand Selector Slicing & ObjectURL Cleanup:**
   - Trong UI components thông thường, luôn dùng atomic selector (`useAuthStore((s) => s.user)`, `useThemeStore((s) => s.theme)`) hoặc `useToastStore.getState()` trong callbacks — ngoại trừ các module đang được mock `new Function` trong `tests/*.test.mjs` khi chưa có adapter selector.
   - Mọi URL tạo từ `URL.createObjectURL` phải dùng `useBlobUrl` hoặc quản lý ref (`imagesRef`) thu hồi sạch khi đổi item/project và unmount.

---

## 🧭 ROADGUARD V2 — MANDATORY DEVELOPMENT GUARDRAILS

Mọi Developer hoặc AI Coding Agent khi bắt đầu task trên repository này **BẮT BUỘC** thực hiện theo trình tự sau:

1. Đọc `AGENTS.md` (file này).
2. Đọc [`docs/ai-handover/00_START_HERE.md`](docs/ai-handover/00_START_HERE.md) (hoặc [`docs/ai-handover/01_MASTER_HANDOVER.md`](docs/ai-handover/01_MASTER_HANDOVER.md) khi cần 1 file tổng hợp độc lập).
3. Đọc đúng tài liệu chuyên sâu theo bảng bên dưới trước khi sửa code.
4. Kiểm tra source code thực tế tại `HEAD` và hợp đồng `docs/contracts/openapi.json` — không đoán mò.
5. Tìm component, service, query factory có sẵn trước khi tạo mới.
6. Bảo toàn **RoadGuard V2 Design System** (Solar Orange Light & Obsidian Dark, semantic tokens, không blur GPU nặng).
7. Bảo toàn kiến trúc **Cache-First & Progressive Loading** (`projectCatalogQuery`, `projectOverviewsQuery`, `AbortSignal`, `mapConcurrent`).
8. Bảo toàn **Auth, RBAC, Zero Money, ETag/If-Match, Idempotency-Key, Readback** và nguyên tắc **ONE ERROR — ONE OWNER — ONE NOTIFICATION**.
9. Chạy đủ cổng kiểm chứng: `tsc -b`, `node --test tests/*.test.mjs`, clean `npm run build` (unset `VITE_ENABLE_SYSTEM_LAB`, xác nhận `LAB_CHUNKS=0`).
10. Báo cáo trung thực mọi regression, blocker hoặc phần chưa đo trên backend thật (`NOT VERIFIED`).
11. Cập nhật tài liệu trong `docs/ai-handover/` ngay trong cùng PR nếu thay đổi component dùng chung, token, query convention, auth hoặc baseline hiệu năng.

### Task-Based Reading Matrix

| Loại công việc | Tài liệu cần đọc trong `docs/ai-handover/` |
|---|---|
| **UI / Giao diện / Styling** | `02_DESIGN_SYSTEM.md` + `03_COMPONENT_CATALOG.md` + `04_UI_PATTERNS.md` |
| **API / Query / Cache / Hiệu năng** | `05_ARCHITECTURE.md` + `06_DATA_AND_PERFORMANCE.md` + `08_BUSINESS_CONTRACTS.md` |
| **Auth / Session / RBAC / Bảo mật** | `07_AUTH_AND_SECURITY.md` + `08_BUSINESS_CONTRACTS.md` |
| **GIS (MapLibre) / AI / Video** | `06_DATA_AND_PERFORMANCE.md` + `05_ARCHITECTURE.md` |
| **Thêm tính năng mới** | `09_FEATURE_DEVELOPMENT.md` + `12_AI_PROMPT_LIBRARY.md` |
| **Sửa bug / Regression** | `11_KNOWN_ISSUES.md` + tài liệu kiến trúc vùng ảnh hưởng |
| **Trước khi mở PR / Merge** | `10_QUALITY_GATE.md` + `13_VISUAL_BASELINE.md` + `14_PERFORMANCE_BASELINE.md` |

---

## ✨ ROADGUARD AUTONOMOUS PRODUCT QUALITY GATE (PERMANENT RULE)

Khi thực hiện **bất kỳ nhiệm vụ nào có ảnh hưởng đến giao diện RoadGuard**, AI Coding Agent bắt buộc chủ động đánh giá chất lượng UI/UX của phần được sửa và các component liên quan trực tiếp — **không chỉ hoàn thành tối thiểu yêu cầu chức năng**.

1. **Information Minimalism:**
   - Không hiển thị dữ liệu chỉ vì backend trả về; không đưa metadata kỹ thuật nội bộ (UUID dài, File ID, SHA-256, raw payload, câu nội bộ `BE`/`FE`) lên UI thông thường.
   - Không lặp lại nội dung, trạng thái, mức độ hay mô tả trùng với button/title; không tạo card-in-card, badge hay separator thừa; không hiển thị hướng dẫn dài dòng hoặc placeholder thiếu dữ liệu phụ (như "Chưa có tọa độ quan sát") tràn lan.
   - Phân tầng rõ P0 (Essential) → P1 (Supporting) → P2 (Contextual / Progressive disclosure) → P3 (Internal technical — ẩn khỏi UI thường nhưng bảo toàn dữ liệu & khả năng kiểm toán).
2. **Theme, Typography & Action Hierarchy:**
   - Tuyệt đối dùng semantic CSS tokens (`--foreground`, `--text-secondary`, `--text-muted`, `--surface-raised`, `--surface-subtle`, `--border`, `--row-hover`, `--accent`, `--danger`, `rg-badge-*`) và Lucide `<Icon />`; **CẤM** hardcode nền sáng (`bg-white`, `bg-[#FFF...]`, `bg-slate-50`, `bg-rose-50`, `text-brand-navy`, `text-[#1E293B]`), rainbow KPI cards, hoặc `material-symbols-outlined`.
   - Kiểm tra độ tương phản WCAG 2.2 AA trên cả Solar Orange Light và Obsidian Dark ở mọi trạng thái (default, hover, active, selected, focus, disabled, error).
   - Phân cấp hành động rõ Primary / Secondary / Tertiary / Destructive bằng `ArcButton`; không dùng màu cam cho mọi nút và không nhồi UUID dài vào tên nút.
3. **Responsive Data Workspace:**
   - Không horizontal overflow toàn trang (`documentElement.scrollWidth <= clientWidth`) và hạn chế tối đa cuộn ngang ở bảng danh sách thông thường.
   - Ưu tiên phân cấp cột (Essential → Supporting → Secondary chuyển vào chi tiết); ưu tiên hiển thị 1 dòng (`whitespace-nowrap truncate` + `title` / detail view) cho tên dự án, tên nhân sự, email, mã hồ sơ; không thu nhỏ chữ quá mức hoặc dùng `overflow-hidden` để che lỗi cắt nội dung.
4. **Performance, Business Preservation & Definition of Done:**
   - Bảo toàn 100% RBAC, Zero Money, APPROVED read-only, WebSession Cookie + CSRF, `authEpoch`, `ETag`/`If-Match`, `Idempotency-Key`, audit trail, evidence integrity và các tối ưu hiệu năng (lazy loading, scoped query cache, `AbortSignal`, `ObjectURL` cleanup).
   - Các quyết định presentation an toàn được phép thực hiện tự chủ mà không hỏi lại từng chi tiết nhỏ; thay đổi business rules/API/security phải xin xác nhận.
   - **Build PASS không đồng nghĩa với hoàn thành:** Tác vụ UI chỉ xong khi đã kiểm tra trực quan (Light + Dark), responsive, interaction, nghiệp vụ liên quan và chạy đủ cổng kiểm chứng (`node --test`, clean `npm run build` với `LAB_CHUNKS=0`).

---

## 🧩 NGUYÊN TẮC VALIDATION 4 LỚP (PERMANENT WORKING RULE)

Mọi form, modal, picker và command ghi dữ liệu trên RoadGuard Web **BẮT BUỘC** triển khai đầy đủ 4 lớp validation độc lập; FE phải chủ động chặn dữ liệu sai định dạng hoặc bất hợp lý ngay cả khi BE chưa chặn (và ghi nhận `BE_VALIDATION_GAP` để BE bổ sung chống bypass API trực tiếp), đồng thời tuyệt đối không tự sáng tạo giới hạn nghiệp vụ chưa có căn cứ:

1. **`INPUT_VALIDATION` (Tính hợp lệ định dạng & kiểu dữ liệu):**
   - Kiểm tra bắt buộc/tùy chọn, trim whitespace, kiểu số hữu hạn (`Number.isFinite`, chặn `NaN`/`Infinity`), miền tọa độ WGS84 (`longitude ∈ [-180, 180]`, `latitude ∈ [-90, 90]`), định dạng UUID, lịch Gregorian thực (chặn ngày không tồn tại như `29/02` năm không nhuận, `31/04`, năm bất thường, chặn JS `Date` rollover), độ dài chuỗi theo DTO.
2. **`LOGICAL_VALIDATION` (Tính hợp lý giữa các trường & thời gian thực):**
   - Kiểm tra quan hệ liên trường (ví dụ: `dueAt > plannedAt`, `toMilliseconds > fromMilliseconds`), chặn lịch tạo mới / dời lịch sang thời điểm đã qua (`<= now` theo `Asia/Ho_Chi_Minh` UTC+07:00), kiểm tra lại ngay trước khi submit và ở tầng command — nhưng **không bao giờ** dùng đồng hồ hiện tại để chặn replay nguyên bản của journal/command đã gửi với cùng `Idempotency-Key`.
   - Không tự bịa giới hạn nghiệp vụ tùy ý (như bán kính tối đa cho `AccessPoint`, thời lượng bay tối thiểu hay giới hạn số lượt ngoài contract).
3. **`BUSINESS_VALIDATION` (Quy tắc nghiệp vụ đã xác nhận từ Backend):**
   - Kiểm tra cửa sổ bảo hành (`startDate..endDate` theo ngày Việt Nam UTC+07:00), trạng thái hợp lệ (`SUPPLEMENT_REQUIRED`, `SUBMITTED`, `IN_PROGRESS`), quyền vai trò (PM vs Supervisor), phạm vi thuộc bộ phân đoạn `PUBLISHED` và `If-Match` / `Idempotency-Key`.
4. **`SERVER_VALIDATION` (Backend là nguồn quyết định cuối cùng):**
   - Tái sử dụng `src/utils/serverValidation.ts` để ánh xạ `HTTP 400/403/409/412/422`, `ProblemDetails.errors` (kể cả field lồng nhau như `accessPoint.point.latitude`), `code`, `reasonCode` và `correlationId` về đúng trường inline trên UI, giữ nguyên dữ liệu người dùng đã nhập và có fallback rõ ràng.

### Quy trình 4 bước Đồng bộ & Duy trì Validation Backend–Frontend (BẮT BUỘC)

Áp dụng cho mọi module hiện tại và các module tiếp theo của RoadGuard Web:

1. **Bước 1 — Đồng bộ validation Backend trước:** Chủ động đọc toàn bộ DTO, validators, services, `docs/contracts/openapi.json` và tài liệu nghiệp vụ BE; tích hợp đầy đủ mọi điều kiện, giới hạn, quan hệ liên trường, quyền hạn và mã lỗi hiện có của BE vào FE trước.
2. **Bước 2 — Rà soát validation còn thiếu:** Kiểm tra các trường hợp dữ liệu sai định dạng, bất hợp lý hoặc thiếu nhất quán mà BE chưa kiểm soát. Triển khai `INPUT_VALIDATION` và `LOGICAL_VALIDATION` phù hợp ngữ cảnh, không mâu thuẫn contract; tuyệt đối không tự đặt giới hạn nghiệp vụ tùy ý.
3. **Bước 3 — Ghi nhận vào file tích lũy duy nhất `docs/ROADGUARD-BE-VALIDATION-GAPS.md`:**
   - Mọi ứng viên thiếu validation hoặc điểm contract chưa rõ phải ghi đủ: Mã vấn đề, Module, Màn hình & trường, Endpoint, Validation BE hiện tại, Validation còn thiếu/cần xác minh, Trường hợp dữ liệu không hợp lý, Cách FE xử lý, Đề xuất BE bổ sung, Test case và Trạng thái xác minh.
   - Phân biệt rõ trạng thái: `BE_MISSING_CONFIRMED` (đã xác minh BE thiếu), `NEEDS_BE_VERIFICATION` (chưa đủ bằng chứng), `CONTRACT_UNVERIFIED` (nghiệp vụ/contract chưa rõ), `BE_FIXED`, `FE_ALIGNED`. **Không kết luận BE thiếu validation chỉ vì OpenAPI chưa khai báo.**
4. **Bước 4 — Duy trì tích lũy & không sửa Backend:** Khi audit module mới, bổ sung tiếp vào `docs/ROADGUARD-BE-VALIDATION-GAPS.md` (không xóa, không ghi đè, không tạo trùng mục của module trước); khi BE cập nhật thì đối chiếu và cập nhật trạng thái. Tuyệt đối không tự sửa source Backend.

---

## 🎯 UI/UX INFORMATION SIMPLIFICATION & DATA QUALITY (PERMANENT WORKING RULE)

Áp dụng bắt buộc song song với Backend-first validation, FE proactive validation, API-driven UI, Design System, Browser verification và Acceptance Matrix cho **mọi module RoadGuard Web**:

1. **Chủ động rà soát từng màn hình theo góc nhìn người dùng thực tế (PM & Supervisor):**
   - Kiểm tra toàn bộ Header, Dashboard, thẻ thống kê, danh sách, bảng, bộ lọc, tab, card, chi tiết, modal, drawer, bản đồ, timeline, tooltip, thông báo và form.
   - Không hiển thị một trường chỉ vì Backend trả về. Đánh giá rõ từng thông tin: có giúp nhận diện/tìm kiếm/ra quyết định không, có bị trùng lặp ở chỗ khác không, có dữ liệu thật từ BE không, có thể đưa vào phần chi tiết mở rộng/đối soát không.
2. **Loại bỏ thông tin không cần thiết & dữ liệu giả:**
   - Loại bỏ/tinh gọn: thông tin trùng lặp, card thống kê không có giá trị, mô tả dư thừa, dữ liệu hardcode giả, KPI/SLA/tỷ lệ % không có căn cứ, giá trị mặc định giả (như `'Hôm nay'`, `'N/A'` thay cho dữ liệu thật), trạng thái nghiệp vụ tự suy diễn, UUID nội bộ dài trên UI thường, enum thô, JSON thô, SHA-256, ETag, Idempotency-Key, OriginId, thuật ngữ kỹ thuật nội bộ (`Spec 17_10`, `CSDL`, `BE`/`FE`), nút vô hiệu hóa không có chức năng (pagination giả), placeholder legacy.
   - Không xóa nhãn tĩnh, design tokens hoặc hằng số hợp lệ; không tạo dữ liệu giả để lấp đầy giao diện; không xóa lịch sử, bằng chứng, cảnh báo phục vụ kiểm toán.
3. **Giữ thông tin nghiệp vụ quan trọng & Mã nhận diện/tìm kiếm:**
   - Ưu tiên hiển thị mã nghiệp vụ chính thức thay vì UUID nội bộ. Nếu chỉ có UUID, hiển thị dạng rút gọn không gây nhầm lẫn (ví dụ `OBS-XXXXXXXX`, `#DEF-XXXXXXXX`), kèm xem/đối soát mã đầy đủ khi cần (`title` hoặc khối thông tin đối soát mở rộng), không tự sinh mã giả và không thay đổi ID gốc.
   - Bảo đảm tìm kiếm hoạt động chính xác theo cả mã đầy đủ và mã đang hiển thị trong phạm vi dữ liệu/API hỗ trợ.
4. **Chuẩn hóa cách hiển thị dữ liệu:**
   - **Lý trình Km và chiều dài đoạn lý trình:** **Cắt lấy đúng 2 chữ số sau dấu thập phân, KHÔNG làm tròn** (ví dụ `1.27999` hiển thị `1.27`, `0.001` hiển thị `0.00`). Tuyệt đối giữ nguyên độ chính xác của dữ liệu gốc, payload API, database và các phép tính. Không áp dụng máy móc cho tọa độ WGS84 hay các đại lượng có yêu cầu độ chính xác khác.
   - **Mã hiển thị ngắn:** Ưu tiên mã nghiệp vụ hoặc tên từ API. Dùng `shortDisplayCode` cho mã FIELD/REPAIR được sinh từ 32 ký tự hex hoặc UUID có prefix hiển thị phù hợp. Giữ tám ký tự hex đầu viết hoa và giữ số 0 đầu. Dùng `shortDisplayCodes` trong danh sách để hiện giá trị đầy đủ khi trùng nhãn, kể cả khác hoa/thường. Giữ giá trị gốc trong tooltip, chi tiết kỹ thuật và sao chép. Đường dẫn, payload, trạng thái, khóa, ETag và dữ liệu đối soát luôn dùng giá trị gốc. Tìm kiếm phía client có thể nhận nhãn đang hiển thị khi dữ liệu đã được tải.
   - Trạng thái và mã lý do phải được Việt hóa theo đúng nghĩa nghiệp vụ; ngày giờ dùng định dạng dễ đọc theo `Asia/Ho_Chi_Minh` (`UTC+07:00`); tuyệt đối không hiển thị `null`, `undefined`, `NaN` hoặc enum thô trên UI nghiệp vụ.
5. **Tiêu chuẩn nghiệm thu bắt buộc:**
   - Mỗi tài liệu Acceptance Matrix phải có mục riêng **`UI/UX Information Simplification & Data Quality`** báo cáo cụ thể: thông tin trùng lặp/dư thừa/hardcode giả đã loại bỏ, thông tin chuyển sang chi tiết mở rộng, mã nghiệp vụ giữ lại, cải thiện tìm kiếm, ảnh BEFORE/AFTER và kết quả browser verification. Không đánh dấu UI/UX `PASS` chỉ vì không overflow hay đúng màu/font.

## Nghiệm thu module theo vai trò PM và Supervisor

- Đăng nhập bằng từng vai trò và kiểm tra menu, submenu, route, deep link, chi tiết, drawer, modal và hành động được cung cấp trong phạm vi dự án.
- Với từng vai trò, ghi bằng chứng riêng về quyền, phạm vi dự án, API, validation, UI/UX, responsive và hành vi trình duyệt. Kết quả của component dùng chung phải được kiểm tra trong phiên của mỗi vai trò.
- Với chức năng chỉ đọc, xác minh quyền đọc và chặn thao tác ghi trái quyền theo contract Backend. Ghi `NOT_APPLICABLE` kèm căn cứ cho ca ngoài phạm vi của vai trò.
