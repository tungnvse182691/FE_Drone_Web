# Dựng và kiểm giao diện PM, Giám sát theo HTML B

## Phạm vi

Bản chuẩn là B-Unslop.html do [builder B](../pm-unslop/build.cjs) tạo. Giữ bản đã duyệt cùng ảnh đối chiếu ngoài repo. Không cập nhật cả chuẩn và ứng viên chỉ để làm kiểm thử đạt. Khung [shell.html](shell.html) và [Tổng quan](overview.js) được dựng lại. CSS, thương hiệu, MapLibre, dữ liệu mẫu, tương tác và các màn khác dùng lại từ [preview](../pm-task-1/preview.css) và [biến thể B](../pm-unslop/office.js). Bản HTML này không kiểm chứng API.

## Dựng cục bộ

Chạy tại thư mục gốc FE, cần Node, Chrome và Playwright trong đường dẫn module. Dùng thư mục đầu ra riêng.

~~~powershell
$ref = "$env:TEMP/pm-reference"
$out = "$env:TEMP/pm-comparison"
node docs/design/pm-unslop/build.cjs $ref
node docs/design/pm-rebuild/build.cjs $out
node docs/design/pm-rebuild/build.cjs $out --portable
Copy-Item "$ref/B-Unslop.html" $out
Copy-Item docs/design/pm-rebuild/compare.html "$out/So-sanh.html"
node docs/design/pm-rebuild/check-parity.cjs "$out/B-Unslop.html" "$out/PM.html" "$out/compare"
node docs/design/pm-rebuild/check-performance.cjs $out
~~~

Mở So-sanh.html để kéo thanh đối chiếu. PM.html cần preview.js, map-engine.js và bốn tệp media cùng thư mục. PM-Portable.html nhúng các tệp đó để gửi riêng. Nền bản đồ trực tiếp cần mạng. Chỉ dùng dữ liệu demo trong những bản này.

## Điều kiện chuyển sang React

1. Chốt tác vụ, quyền, phạm vi dự án và hợp đồng. Dựng màn Giám sát riêng nếu B chưa có, dùng cùng khung và đúng hành động của vai trò. Không sao chép quyền PM.
2. Dùng đúng thứ tự DOM, CSS và breakpoint của B. Kiểm sidebar 244/68 px, drawer, header, nền, icon, font, STT riêng, nhãn cạnh số, focus, cuộn, phóng bản đồ và giảm chuyển động. Không thêm viền cam trên thẻ.
3. Đối chiếu từng màn với cùng dữ liệu, đồng hồ, font và tile. Tổng quan có hai phạm vi, sáng/tối và 390×844, 768×1024, 1280×800. Không che giao diện. Yêu cầu hình học trùng, nội dung trùng và không tràn ngang. Báo riêng tổng pixel khác và số vượt 1 đơn vị màu mỗi kênh do Chrome có thể vẽ khác khi so B với B. Chỉ ghi trùng từng pixel khi changedPixels bằng 0. Lưu ảnh chuẩn, ứng viên, diff và JSON theo nhiệm vụ.
4. Sau khi HTML đạt, phân công riêng khung, nội dung và kiểm thử. React dùng dữ liệu API đúng phạm vi. Đối chiếu React riêng trên fixture cố định, sau đó kiểm các trạng thái thật gồm đang tải, trống, không có quyền, lỗi và dữ liệu dài. Không đưa fixture hoặc HTML mẫu vào bundle ứng dụng.
5. Đo trước và sau cùng môi trường. Theo dõi dung lượng trước và sau bản đồ, FCP, truy vấn và số lần render. Kiểm thử HTML chạy xen kẽ, bỏ lượt làm nóng rồi lấy trung vị 5 lượt, chặn mạng ngoài. metricsFrameMs là thời điểm callback requestAnimationFrame đầu sau khi dãy chỉ số có trong DOM. Phép đo này không bao gồm thời gian bản đồ hoàn tất. React trì hoãn media và thư viện bản đồ, dùng chung cache theo người dùng và dự án, hủy truy vấn cũ khi đổi phạm vi. Chỉ memo hóa khi số đo cho thấy cần thiết.

## Kiểm lại quyền dự án B08

Sau khi build, dùng `node docs/design/pm-rebuild/check-scope.cjs` khi môi trường QA đã mở. Cung cấp các biến môi trường `SUP_EMAIL`, `SUP_PASSWORD`, `PM_EMAIL`, `PM_PASSWORD`, `PM2_EMAIL` và `PM2_PASSWORD` từ kho riêng. Cần hai PM có cả dự án được bàn giao và dự án ngoài phạm vi. Bài kiểm mở bản build trên loopback, đăng nhập, đọc danh mục từng trang hai bản ghi bằng cursor thật, kiểm tra quyền nhân sự, URL ngoài phạm vi và liên kết chính sách, lịch công việc. Không ghi dữ liệu nghiệp vụ.
