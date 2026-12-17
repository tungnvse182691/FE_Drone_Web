# RoadGuard Web V2 · Đặc tả đã duyệt · Phương án B · 18/12/2026

TARGET_CONFIRMED · Chặng 1 chỉ FE00 → FE02. Dừng duyệt ảnh trước FE03.

## 1. Phạm vi duyệt

Thực hiện cả PM và Giám sát trên nhánh feat/ui-v2-redesign từ goatH. Giữ URL, Auth, ProtectedRoute, adapter đã kiểm chứng và cấu hình build. Dựng UI React mới theo từng màn. S1 Điều phối là màn chuẩn. Chụp ảnh màn chuẩn ở 1440×900, 1280×720 và 390×844 bằng Playwright. Dừng tại FE02. Chỉ sau khi chủ dự án duyệt thẩm mỹ mới thực hiện FE03 → FE11 và Vercel Preview.

Đích phát hành là URL Vercel Preview của nhánh mới thuộc project roadguard-web-goath. Giữ nguyên địa chỉ QA chung trừ khi chủ dự án chọn thay bản đang phục vụ. Không merge tự động vào goatH. Dùng tài khoản GitHub HoangAnhVu2207. Xác minh tài khoản và quyền Vercel khi triển khai.

## 2. Căn cứ và bàn giao

- FE tungnvse182691/FE_Drone_Web, HEAD và origin/goatH tại thời điểm rà là 0e79233149bfc753eb6bf967db87e8bfc39dd1be. Còn tệp chưa theo dõi ở checkout gốc. Kiểm lại HEAD, status và remote trước khi tạo worktree riêng. Không mang theo dist, .vercel, .env, báo cáo cá nhân hay Git lồng.
- BE đối chiếu PM29 54bf8afa. Bộ gốc G:/My Drive/ChatGPTRP/News/Web/20261218-RoadGuard-UI-V2-54bf8afa. Đọc 01–04, operations.json, S1.controls.json, hợp đồng theo phiên bản và xác nhận server hiện hành. 132 thao tác được lập chỉ mục và 86 mục tham khảo không phải giấy phép tự tạo nút. Thiếu ví dụ phải kiểm nguồn hoặc test HTTP. Nếu tài liệu lệch code, ghi nhận lệch và xác nhận quy tắc đã duyệt trước khi sửa.
- Sau duyệt, ghi đè quy tắc thẩm mỹ HTML-first chỉ trên nhánh V2 trong AGENTS.md, DESIGN.md, .agents/rules/web-layout.md, skills/roadguard-web và hướng dẫn liên quan. Không duy trì hai nguồn thiết kế. Giữ ma trận hành vi Q01–Q18, Q04b và ca PM. Bảo toàn quyền và hành vi truy cập URL sâu, Back, đổi phiên, đổi dự án. Không dùng bộ HTML cũ làm chuẩn ảnh.
- Superpowers cho thiết kế, lập kế hoạch, TDD và kiểm chứng. Sol 6.2 medium cho code theo luật FE, Astra cho đặc tả và review. Hai skill thiết kế đề xuất là UI UX Pro Max ở bước chọn bố cục và Impeccable khi rà ảnh. Đã cài tại .agents/skills, UI UX Pro Max b8120d26 và Impeccable c4e8ace6. Xác minh nguồn và phiên bản trước dùng, ưu tiên phạm vi project. Không cài CLI toàn máy hoặc chồng thêm bộ luật Taste và frontend-design. Nếu không khả dụng, ghi rõ và dùng DESIGN.md cùng checklist thủ công. fe-contract-screen và fe-local-verify điều khiển luồng nghiệp vụ và QA.

## 3. Kiến trúc và phạm vi

Chọn thay từng route trong cùng repo. Sửa CSS cũ hàng loạt có nguy cơ giữ lại bố cục cũ. Viết repo mới làm tăng chi phí đồng bộ Auth, proxy và phân quyền. Không tạo thêm router hay API client song song.

1. Lập bảng route hiện có từ src/App.tsx, src/config/navigationCore.ts, Sidebar và các alias. Mỗi route phải có vai trò, màn đích, chức năng giữ lại, khóa API, trạng thái test và quyết định giữ, chuyển hoặc chưa đủ nguồn. Không tự xóa chức năng ít dùng. Giữ đăng nhập, đổi mật khẩu bắt buộc, hồ sơ và thông báo tương thích với shell.
2. Nền chung và S1 /sup/cases. Chốt bộ component, ảnh chuẩn, thao tác bàn phím và cơ chế phân quyền. Không nhân rộng khi S1 còn P0/P1.
3. Tổng quan, danh mục dự án, thành viên, lịch, ưu tiên, thông báo. SUP quản lý dự án và giao PM. PM thêm Crew và Operator theo quyền. Không dùng số dòng hiện có làm tổng.
4. Hình học, phân đoạn, tuyến R4, chính sách, bản đồ. Giữ đúng ba loại ID đoạn, phiên bản và tuyến. Hai mép hở ở ±widthM/2 mét, làm mượt chỉ để vẽ. Không tự chế độ rộng khi thiếu nguồn.
5. PM xác minh Case, kho lỗi, giao Crew, đồng bộ, kết quả và sự cố. Đo nhiều lỗi cùng tuyến, không tự loại dòng. Đổi phiên bản giữ nháp. Không mở nhiệm vụ Fast Track riêng.
6. Kế hoạch, thực hiện, xử lý từng vòng, duyệt và nghiệm thu SUP. Đợt chỉ Fast Track không giao Crew lại. NORMAL giữ khóa tới W31. Kiểm đúng Report nhận ảnh.
7. Chuyến bay, AI, thiết bị, tài khoản, báo cáo, nhật ký, hồ sơ, các màn còn lại trong bảng route. B6 nhóm theo khoảng thật và legId, hạn bắt buộc, quá hạn vẫn tiếp nhận. Không suy trạng thái AI từ clip mới nhất.
8. So ma trận cũ/mới, gỡ import dư sau khi chứng minh không còn caller. Mỗi cụm có commit, ảnh và bằng chứng test riêng. Chưa hoàn tất nếu còn màn nghiệp vụ ngoài ma trận chưa giải thích.

## 4. Rule thiết kế và kỹ thuật

- Giữ React, Vite, TypeScript, Tailwind 3, shadcn new-york, Radix, Lucide, MapLibre và TanStack Query đang có. Không chạy lại shadcn init. Rà component cũ trước tái dùng. DataTable hiện hữu đủ cho danh sách đơn giản. Chỉ thêm TanStack Table khi cần quản lý cột phức tạp, phân trang, lọc và sort vẫn do BE xử lý. Chỉ dùng một thư viện chart khi có dữ liệu chuỗi thời gian và đơn vị thực. Không cài Tremor để thêm KPI trang trí.
- Tách token, component dùng chung, adapter và tính năng. Ưu tiên src/features/dispatch, phạm vi .rg-v2 và portal tương ứng. Kiểm kiểu CSS variable hiện có trước chuyển HEX sang HSL. Không đổi global làm hỏng trang chưa chuyển. Một thành phần chung cho nút, ô nhập, bảng, trạng thái, hộp thoại, phân trang và lỗi. Mỗi lệnh có pending, chống bấm đôi và phản hồi tại chỗ.
- Theo DESIGN.md. Sidebar #111315 và không gian sáng #F8FAFC, primary #EA580C, CTA chữ trắng #C2410C.
- Số dùng tabular-nums, mã và trạng thái tách riêng. Không để nút xuống dòng. Nhãn luôn hiện, đơn vị sát giá trị, lỗi ngay dưới trường. Một hoặc hai bộ lọc đặt trực tiếp, từ ba gom panel có tóm tắt lựa chọn. Không cho lọc cục bộ khi dữ liệu phân trang. Focus thấy rõ, Tab đúng thứ tự, Esc trả focus, không dùng màu làm tín hiệu duy nhất. Một chủ đề cố định.
- Mỗi điều khiển ghi nhãn, role, điều kiện, API key hoặc LOCAL, dữ liệu gửi, lỗi, GET đọc lại và ca test. Mục referenceOnly hoặc UNKNOWN chưa được phép mở. Với LOCAL không tự thêm request nghiệp vụ. Không lưu proof, cookie, token, ảnh riêng tư vào log, fixture hoặc Git. Hủy request cũ khi đổi phạm vi.

## 5. Màn chuẩn S1

SUP mở /sup/cases thấy hàng chờ liên dự án bên trái, bản đồ và vùng quyết định bên phải. Không ép chọn dự án. 1440×900 danh sách 368px, 1280×720 dùng 320px, khe 16px, map tối thiểu 240px. Dưới 768px đi danh sách → chi tiết, Back giữ vị trí. Không có hàng chọn thì không mở lệnh. Cuộn riêng từng vùng, thanh quyết định không che ứng viên cuối.

|Thao tác|Khóa|Điều kiện kiểm|
|---|---|---|
|Tìm và sắp xếp|searchRoutingInbox|Không gọi W07 từng dòng. Đổi lọc bỏ cursor|
|Chọn phản ánh|W07|Khóa caseId + reportId. A về sau B không đổi nội dung B|
|Đối chiếu đường|CompanyMap|Đúng projectId, roadSectionId, routeVersionId. Không dùng routeId W39 thay W07|
|Xem ảnh|W41 rồi Photo|Theo đúng Report và quyền. Xóa khi chuyển hồ sơ hoặc mất quyền|
|Chuyển dự án|W08|Người dùng chọn eligible, GPS đủ, đúng evaluationVersion, If-Match và Idempotency-Key|
|Yêu cầu bổ sung|W09|Đúng Report, lý do và nội dung. Không gửi đồng thời W08|

Không chọn sẵn dù chỉ có một tuyến. Không tự tính eligible. Khi 409/412 đọc lại, bỏ chọn cũ, giữ lời nhắn. Kiểm danh sách trống, tìm không thấy, ảnh thiếu, lỗi map, mất mạng, 403 và phiên bản hết hạn. Cấm tự thêm bác bỏ, xóa hay chuyển hàng loạt.

## 6. Khi thiếu API

Phân biệt adapter sai, QA chạy bản khác, quyền đúng nhưng bị giới hạn, tài liệu thiếu và BE thực sự thiếu. Tái hiện bằng request tối thiểu có đúng vai trò. Nếu hành vi đã được duyệt và thiếu dữ liệu kỹ thuật, tự bổ sung BE tương thích ngược, test đỏ trước, sửa, kiểm đúng và sai vai trò, chéo dự án, lọc trước phân trang, lỗi và phiên bản. Cập nhật OpenAPI, tài liệu và ca kiểm thử. Không suy quyền mới, đổi chính sách, mở dữ liệu cá nhân hoặc reset DB để làm UI chạy.

**Chỉ chuẩn bị thay đổi và test trên nhánh BE riêng. Bắt buộc xin xác nhận trước khi push BE hoặc cập nhật server.** Sau xác nhận mới thực hiện quy trình bên dưới. Kiểm HEAD, đọc SERVER-RULES, chạy CI đúng phạm vi và chỉ cập nhật QA khi xanh. Ghi News/news.md trước gián đoạn với thời hạn, gia hạn trước khi hết, kiểm backup và rollback, một thao tác nặng mỗi lần. Xác minh SHA, health, CORS có cookie, CSRF, tài khoản PM và SUP, endpoint vừa đổi, cập nhật News/Web và News/Mobile kèm giờ và phiên bản. Tắt tài nguyên Docker local của đợt test. Không sửa server khi lỗi thuần FE.

## 7. Nghiệm thu và phát hành

- Kiểm build npm run build, test adapter và phân quyền, node docs/fe-handoff/check-s1.mjs, hồi quy theo ma trận. Playwright MCP kiểm DOM, request, console, lỗi và ảnh 1440×900, 1280×720, 390×844 với chủ đề đã chốt. Mỗi loại màn có dữ liệu, trống, tải, lỗi, popup, bàn phím, Back và nội dung dài. So ảnh cùng fixture. Kiểm thao tác ghi bằng dữ liệu cô lập. Tách rõ mock, API thật và NOT RUN.
- Ngăn P0 gồm vượt quyền, sai đối tượng, ghi trùng, mất nháp, crash hoặc lỗi HTTP không dự kiến chặn việc. P1 gồm vỡ layout, CTA bị che, tràn, không thể thao tác bằng bàn phím, thiếu trạng thái chính. Sửa và chạy lại trước phát hành. Không đánh dấu đạt từ build đơn thuần.
- Sau duyệt FE02 và hoàn tất FE11 mới push nhánh riêng. Kiểm dự án Vercel đã liên kết, env Preview, Vite rewrite, API origin, HTTPS và cookie. Xác minh URL Preview cố định theo nhánh nếu có. Nếu cần CORS chỉ thêm đúng origin đã kiểm soát, không wildcard. Thử đăng nhập cả hai role, refresh đường dẫn sâu, gọi API thật, ảnh, map và đăng xuất. Không thay alias QA ngoài phạm vi. Lỗi thì giữ bản cũ và báo nguyên nhân.
- Bàn giao URL, SHA FE và BE, CI, ảnh, danh sách route, kết quả theo vai trò, thay đổi API, giới hạn chưa kiểm và cách quay lại bản trước. Không đẩy credential hoặc báo cáo chứa dữ liệu riêng tư.

