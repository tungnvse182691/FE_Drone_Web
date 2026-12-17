# Cách thiết kế Web đồng bộ với Mobile RoadGuard

Dùng khi thêm hoặc chỉnh UI cho PM, Supervisor và các màn Web dùng chung. Mở [DESIGN.md](../../skills/roadguard-web/DESIGN.md), [rule layout](../../.agents/rules/web-layout.md), [skill](../../skills/roadguard-web/SKILL.md) và [catalog component](03_COMPONENT_CATALOG.md). Xem [quy trình từ HTML đến triển khai](HTML-FIRST-UI-WORKFLOW.md) để chia Task 1, chốt preview và phân công sub-agent.

## Từ yêu cầu đến màn hình

| Bước | Đầu ra dùng được |
| --- | --- |
| Constitution | Chốt Web runtime, phiên bản Mobile đối chiếu, quyền, phạm vi đổi giao diện và quy tắc dữ liệu. |
| Specify | Ghi tác vụ cần hoàn tất, màn vào/ra, trạng thái, nội dung quan trọng và ảnh mẫu phù hợp. |
| Clarify | Liệt kê điểm thiếu dữ liệu, quyết định thay đổi luồng/quyền hoặc chỗ thứ tự thao tác chưa rõ. Chốt phần ảnh hưởng người dùng. |
| Plan | Chọn shell, component tái sử dụng, cách co layout, cách mở chi tiết và trạng thái theo contract. Preview là hạng mục đầu tiên cho màn mới hoặc đổi cấu trúc thao tác. |
| Tasks | Tách preview và duyệt, UI, nối dữ liệu, kiểm và bàn giao. Ghi đường dẫn từng màn và quyền test. |
| Analyze | Đối chiếu mẫu, Web runtime và API, đọc lại phạm vi, kiểm thao tác nhầm ID, quay lại, dữ liệu vắng và lỗi cập nhật. |
| Implement | Dựng preview tách dữ liệu mẫu. Sau duyệt mới nối API cho phần thiết kế mới. Giữ phiên bản preview đủ để đối chiếu với Web tại thời điểm nghiệm thu. |

Với màn đang dùng API, chỉnh chữ, lề hoặc xếp hai cột thành một cột mà vẫn giữ thứ tự thao tác, viewer và quyền thì kiểm ngay trên màn hiện có. Khi thêm màn, đổi điểm mở viewer hoặc đổi bước bấm nút chính, duyệt preview Web trước khi triển khai luồng mới. Giữ phần tích hợp đang chạy trong lúc duyệt mẫu.

## Phiếu giao một màn

~~~md
### Tên màn / vai trò / tác vụ
- Route vào, đối tượng được chọn, route quay lại, quyền xem/thao tác
- Ảnh Mobile tham chiếu và commit, màn Web gần nhất và component dùng lại
- Thứ tự khối trên desktop và hẹp, nút chính, điểm trở về sau khi đóng panel
- Trường UI → nguồn API/DTO → trường bắt buộc hoặc vắng được → cách hiển thị
- Hành động → điều kiện quyền → phản hồi BE → readback hoặc thông báo lỗi
- Điểm thiếu BE → method + path đã xác nhận, operationId hoặc mã catalog nếu có → tác động và cách UI tạm thể hiện
- Ma trận kiểm, kết quả, ảnh hoặc log, phần chưa chạy
~~~

## Hai mẫu bố cục

| Tác vụ | Desktop | Web hẹp | Điểm nghiệm thu |
| --- | --- | --- | --- |
| PM xem lỗi và bằng chứng | Header hiển thị mã và trạng thái của lỗi. Bộ lọc trên danh sách, MapLibre cạnh danh sách nếu đủ chỗ. Panel cho ảnh, vị trí và tác vụ được cấp quyền. | Mã, giai đoạn và thao tác chính lên trước. Ưu tiên một vùng xem danh sách hoặc bản đồ tại một thời điểm. Mở ảnh đủ lớn trong viewer. | Chọn hàng hoặc marker cùng ID. Đóng viewer về đúng ảnh đã mở. Tải lại giữ ngữ cảnh nếu route hỗ trợ. Vắng ảnh hiển thị đúng nguyên nhân ở vùng ảnh. |
| Supervisor xem hàng đợi và hồ sơ | Bảng có thứ tự ưu tiên đã xác minh, xem tóm tắt trong panel. Mở hồ sơ riêng nếu cần nhiều ảnh/quyết định có lịch sử. | Mã, tên tuyến, trạng thái và hạn nếu có. Các cột ít dùng chuyển vào chi tiết. Nếu cần so sánh cả bảng thì đặt cuộn trong bảng. | Quay lại giữ lọc và lựa chọn hợp lệ. Quyền 403 có đường quay lại. Tên tuyến dài không làm mất mã hay trạng thái. |

Hai mẫu trên mô tả tổ chức màn. Xác nhận trường, hành động và quyền với hợp đồng trước khi biến thành yêu cầu triển khai.

### Khi thiếu một trường ảnh

Trong preview có thể dùng ảnh mẫu có nhãn. Khi tích hợp thật, phân biệt **Chưa có ảnh**, **Không tải được ảnh** và **Bạn không có quyền xem ảnh** từ dữ liệu/phản hồi có căn cứ. Nếu response hiện chưa có trường, hiển thị thông tin hiện có và ghi rõ phần ảnh chưa được cung cấp. Khi bằng chứng là điều kiện bắt buộc, giữ quy tắc chặn thao tác theo hợp đồng. Gửi BE tên màn, quyền, method + path đã xác minh, operationId hoặc mã catalog nếu có, DTO, trường đề xuất, nullability, ví dụ an toàn và tác động tới quyết định của PM/Supervisor. Ví dụ `204`, `403` hoặc ảnh chưa khai báo chỉ được gán ý nghĩa theo endpoint thực tế.

## Kiểm trên Chrome

1. Từ trạng thái người dùng đúng quyền, dùng Playwright thao tác qua nút và link có tên truy cập. Chọn hai đối tượng trùng tên, đổi bộ lọc, mở viewer, nhấn Escape, Back và kiểm lỗi mạng/lỗi tải ảnh. Kiểm kéo bản đồ, marker và phương án xem bằng danh sách khi phù hợp.
2. Mở Chrome DevTools, xem ở 1440 × 900, 1024 × 768 và 390 × 844, thử quanh 768 px nếu sửa sidebar. Xem sáng/tối, zoom 150%, tên tiếng Việt dài và cuộn tới hàng cuối. Kiểm computed font, vùng bấm, contrast thực tế, focus, tràn, console và network. Dùng Playwright MCP/script hoặc DevTools MCP nếu đã cài. Có thể hoàn thành các bước bằng Chrome và DevTools khi tool MCP vắng.
3. Kiểm bằng hai lượt. Lượt bố cục xem thương hiệu, thứ bậc, ưu tiên và khả năng hoàn tất thao tác. Lượt tích hợp xem quyền, ID, dữ liệu, lỗi phục hồi và trạng thái gửi. Chụp ảnh hoặc lưu log theo màn và viewport, che dữ liệu nhận dạng. Ghi rõ ca nào chạy với mẫu và ca nào dùng BE thật.

Khi thiết kế mới lấy nguồn từ BE mới, cập nhật phiếu màn và bảng truy vết trường trước. Khi thay đổi token hoặc component dùng chung, cập nhật DESIGN và tài liệu Web liên quan trong cùng đợt.
