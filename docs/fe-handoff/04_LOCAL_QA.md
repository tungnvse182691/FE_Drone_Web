# 04 · Kiểm thử cục bộ và điều kiện phát hành

## Chạy
Từ checkout riêng của FE xác nhận base SHA, npm run build (tsc -b và vite build). Nếu Vite đúng dự án đang chạy thì dùng lại. Nếu chưa có, npm run dev -- --host 127.0.0.1 --strictPort --port 5173. Dùng origin được cấu hình cho proxy và cookie. Không chỉnh SameSite hoặc tắt bảo vệ để vượt lỗi. Không bật fallback sang mock khi mất API. Dùng @playwright/mcp đã cấu hình trong agent. Với agent chưa có MCP, đăng ký server playwright dùng npx và gói @playwright/mcp theo quy trình quản lý công cụ của máy. Không cần cài package vào ứng dụng để dùng MCP.

Tách ba nhóm bằng chứng. FIXTURE cho trạng thái khó tạo, HTTP READ cho GET theo tài khoản QA hợp lệ, E2E WRITE chỉ với DB local hoặc dự án thử được phép ghi. Tạo một context riêng cho mỗi vai trò, không sao chép cookie. Dùng tài khoản qua kho bí mật. Chỉ chụp dữ liệu giả lập hoặc đã che. Cài fixture ở lớp mạng test, cho lỗi nếu có request ngoài danh sách. Không lưu dữ liệu giả vào bundle phát hành.

## S1 làm trước
Chuẩn bị Case có hai Report khác điểm, một Report thiếu GPS, một có hai ứng viên, một không có ảnh. Chuẩn bị hai trang limit=2, một ảnh hết quyền và một phiên bản bị thay đổi. Dùng mẫu W07 trong 02 làm gốc cho fixture, tách các UUID của từng bản ghi. Không gán tọa độ minh họa lên dữ liệu thật.

|ID|Thao tác|Quan sát bắt buộc|
|---|---|---|
|S01|Mở SUP, vào Phản ánh|Một truy vấn searchRoutingInbox, không N+1, không tự chọn tuyến|
|S02|Tìm mã cuối trang, đổi sort rồi xóa tìm|Tìm phía server, reset cursor, không truyền search rỗng, không trùng hàng|
|S03|Chọn A rồi B khi A chậm|W07 của B quyết định pin, ảnh, phiên bản và CTA. A về muộn bị bỏ|
|S04|Chuyển hai Report cùng Case|Không giữ ảnh hoặc route của Report cũ. Map đối chiếu đủ ba khóa|
|S05|Hai ứng viên hoặc thiếu GPS|Không chọn mặc định. Thiếu GPS không có POST W08|
|S06|Mở ảnh, hết proof, 503 thumbnail|Không lộ ảnh sau khi mất quyền. Chỉ fallback bản gốc khi được phép|
|S07|Chọn đúng đoạn, bấm chuyển hai lần|Chỉ một lệnh W08, đúng If-Match và evaluationVersion. Đọc lại hàng chờ|
|S08|Gửi yêu cầu bổ sung|Một W09, đúng reportId và trường lý do, không kèm W08|
|S09|Giả lập 409, 412, 428|Giữ nháp, bỏ chọn cũ, đọc lại nguồn, không POST tự động|
|S10|Trống, không có kết quả, mất mạng, 403|Bốn cách hiển thị riêng. Không nhầm rỗng và mất quyền|
|S11|PM mở URL SUP, đổi tài khoản|Không hiển thị ảnh hay lệnh SUP. Xóa dữ liệu nhạy cảm cũ|
|S12|Tab, Shift+Tab, Esc, Back, zoom và mở popup|Focus quay về đúng nút. Không mất vị trí hoặc che CTA|

## Hồi quy sau khi nhân rộng
|ID|Kịch bản|Kết quả|
|---|---|---|
|R01|Đăng nhập, gia hạn, logout rồi Back|Phiên đúng vai trò, không còn nội dung riêng sau logout|
|R02|PM/SUP mở tổng quan chung và từng dự án, có chuyến chưa nộp clip|Không 500. Tổng lấy từ BE, không cộng các trang|
|R03|SUP giao PM, PM thêm Crew và Operator, kiểm ngoài dự án|Đúng ngày hiệu lực, phân quyền server và danh sách đủ điều kiện|
|R04|Nháp hình học → trả → trình lại → duyệt → phân đoạn → tuyến|Không lẫn routeVersionId và routeId, kiểm thay ETag|
|R05|Thiếu chính sách, sau đó phát hành đủ và thay phiên bản|Việc mới dùng bản mới, việc đã giao giữ bản cũ|
|R06|Giao 5 lỗi một tuyến, thử lỗi trùng và khác tuyến, khóa đồng thời|Chỉ một nhiệm vụ khi hợp lệ. Lỗi chỉ đúng dòng, không tự loại|
|R07|FIELD hai báo cáo cùng số điểm, đổi điểm sau khi mở nháp|So verificationTargets theo ID trước W20|
|R08|Crew nộp trễ, Fast Track và sự cố mất ảnh|Không tự đóng, giữ bằng chứng, chỉ hiện action được phép|
|R09|PM chốt nhiều Report cùng Case, thử gắn nguồn đã nghiệm thu|Chốt một lần, tái phát tạo lỗi mới và liên kết|
|R10|Gói NORMAL 3 dòng, đạt, làm lại và xác minh|Chờ đủ vòng. Không mở tuyến tới W31. Ảnh cũ bất biến|
|R11|Đợt chỉ Fast Track và đợt hỗn hợp|Không giao lại việc Fast Track. Sau W31 chỉ đúng Reporter thấy kết quả đủ điều kiện|
|R12|4 km hai làn rồi giữa, bổ sung và đổi clip|Ba legId, hạn đúng, thời gian nộp đủ không đổi. Không xem clip bị thay|
|R13|AI chưa có nguồn, sau đó có clip hợp lệ|409 đúng thông báo, không quyết định nhầm phiên bản|
|R14|Đổi vùng bản đồ, zoom, đổi dự án, đổi bộ lọc|Bỏ cursor, không còn pin cũ. Hai mép hở đúng bề rộng|
|R15|Thông báo, nhật ký, báo cáo, quyền SUP/PM|Không gộp quyền. Mở đúng đối tượng, tôn trọng PARTIAL|

## Mẫu báo cáo
|SHA FE/BE|Ca|Nguồn|Role|Viewport|HTTP và UI kỳ vọng|Thực tế|Ảnh|PASS/FAIL/BLOCKED/NOT RUN|
|---|---|---|---|---|---|---|---|---|

Lưu ảnh theo role/màn/viewport/trạng thái. Kiểm 1280×720, sidebar đen và vùng làm việc sáng. Chờ font và request ổn định. So chiều rộng tài liệu, dòng nút, focus, độ tương phản và khoảng trống. Chỉ đánh PASS với bằng chứng. Bộ build, S01–S12, ca liên quan, quyền, ảnh duyệt và lỗi P0/P1 là điều kiện trước khi đưa màn mẫu vào nhánh phát hành. Không tính ca chưa chạy là đạt.

## FE11 · Kiểm tra sau khi đăng nhập

Chạy node docs/fe-handoff/check-s1.mjs, sau đó node --test --test-concurrency=3 "tests/*.test.mjs" "src/features/dispatch/*.test.mjs" "src/components/v2/*.test.mjs" "src/api/pm12/*.test.mjs" và npm run build. Dùng fixture ở tests/fe02 chỉ trong context riêng.

Với mỗi vai trò, mở trang tổng quan local trong một context Playwright riêng và chọn một dự án QA có quyền đọc. Chạy hàm ở tests/fe11-read.playwright.js bằng browser_run_code_unsafe. Script chỉ chuyển màn hình, không gửi lệnh nghiệp vụ. Kiểm tra thêm từng trạng thái rỗng, chi tiết và chuyển dự án. Xem lại ảnh và kiểm tra nội dung thật của từng màn trước khi kết luận. 401 kiểm phiên và gia hạn trước đăng nhập cần tách khỏi lỗi sau đăng nhập.

Khi phát hành Preview, kiểm tra CORS đúng origin, cookie phiên, CSRF, ETag, đăng xuất và từ chối origin ngoài danh sách. Không thay đổi production alias.
