# B2–B3 · Dự án, nhân sự, thiết bị và bản đồ

Đối chiếu tại nhánh `goatH`, bắt đầu ở `d6d10b16`. Trong lúc làm, workspace chung chuyển qua `490e02e`. Các thay đổi FE của nhóm màn này đã vào commit tích hợp chung `8946fb9`. Các thay đổi bên ngoài nhóm màn này thuộc công việc song song.

- Tương tác và trình bày theo HTML B, mẫu Giám sát và hai bước B2/B3. Mẫu Giám sát chỉ minh họa popup, bảng và thứ tự nút. [Danh mục và nhân sự B](../pm-unslop/office.js) · [Bản đồ và tim tuyến B](../pm-task-1/geo.js) · [Mẫu Giám sát](sup-projects.html) · [QA B2–B3](QA-LIVE-PM-SUP.md)
- Căn cứ nghiệp vụ là bản tin server, Web PM13 14:19 `bebb11ce` cùng ZIP (`README.md`, `openapi.pm13.json`, `ui-flow.yaml`) và cập nhật Web 16:05 `1da39eb9`. ZIP ghi phạm vi bổ sung phản hồi PM13. Cập nhật 16:05 quy định phiên, CORS và upload cho Web QA. Đường gọi trong mã FE được ghi nhận như hiện trạng triển khai.

## Đã chỉnh trong FE

| Màn | Thay đổi |
| --- | --- |
| Danh mục PM và Giám sát | PM mở lưới kèm bản đồ. Giám sát mở bảng theo mẫu và có thể chuyển sang lưới. Cả hai dạng dùng cùng popup **Chi tiết dự án**. Bảng có cột **Tuyến** riêng và đặt **Chi tiết dự án → Tổng quan → Sửa dự án** theo mẫu. Thao tác lưu trữ và đóng vận hành dùng điều kiện hiện có. |
| Tổng quan dự án | Tên dự án và **Về danh mục** ở đầu màn. Thông báo tải thiếu nằm giữa tiêu đề và hồ sơ. |
| Bản đồ, Kho lỗi và Tim tuyến | **Tim tuyến** mở đúng UUID dự án. PM chuyển giữa **Bản đồ tuyến** và **Kho lỗi**. Từ Tim tuyến, **Bản đồ** dùng lại URL nguồn trong cùng dự án. Bản đồ giữ UUID tuyến, đoạn đường và lỗi trong URL. Các kết quả trong phạm vi vẫn quyết định điểm hoặc bản ghi được hiển thị. |
| Nhân sự | Header PM hiển thị dự án đang xem. Giám sát dùng một panel **Danh sách tài khoản** với tìm kiếm, vai trò, trạng thái và **Đặt lại** theo thứ tự của mẫu. |
| Thiết bị Drone | Bộ lọc được ghi rõ **Trạng thái thiết bị**. Popup đăng ký/chỉnh sửa có **Hủy** trước nút ghi, với cùng chặn thao tác khi đang lưu. |

## Chênh lệch cần quyết định hoặc xác minh

| Màn và bước | Căn cứ và hiện trạng | Ảnh hưởng / quyết định |
| --- | --- | --- |
| B2 · Danh mục → tìm theo mã dự án / Nhân sự → tìm theo mã người | PM13 liệt kê bảy trường mã 5 ký tự (task, mission, defect, result, package, case, report). FE dùng `projectCode` hoặc `code` hiện có cho danh mục `GET /api/v1/projects?search=…` và tên cho `GET /api/v1/projects/{projectId}/operations/members?search=…`. Handoff 14:19 chưa mô tả mã hiển thị riêng hay trường tìm mã người. | Giữ mã dự án do API hiện tại trả và tìm người theo tên. Owner cần chốt trường DTO và ngữ nghĩa tìm kiếm nếu B2 yêu cầu mã ngắn riêng cho dự án hoặc người. |
| B2 · Nhân sự PM → tất cả dự án, mở hàng và xem việc | HTML B mô tả danh bạ liên dự án và xem trước phân công ngay trong hàng. FE dùng `GET /api/v1/projects/{projectId}/operations/members` theo dự án. **Liên hệ** đọc `member-contacts`. **Xem nhiệm vụ** và **Xem chuyến bay** đọc lần lượt `operations/tasks?crewId=…` và `operations/drone-missions?operatorId=…` trong popup. | Giữ yêu cầu chọn dự án và đọc phân công khi người dùng mở. Owner cần chốt quyền xem hợp nhất, cách đếm người thuộc nhiều dự án và tiêu chí chọn “việc hiện tại” nếu muốn đưa nội dung lên hàng. |
| B2 · Nhân sự PM → Thêm thành viên | FE hiện dùng `GET /api/v1/projects/{projectId}/members/eligible` theo Crew/Operator và đọc lại sau luồng thêm thành viên hiện có. PM13 ZIP tập trung vào bổ sung phản hồi và chưa mô tả thay đổi quyền hoặc quy tắc trùng khi thêm. | QA cần thử người đã có, người không đủ điều kiện, thêm hai vai trò hợp lệ và đọc lại. Xem chuyến bay tiếp tục dùng `missionCode` để hiển thị, `missionId` để mở W33, theo PM13. |
| B2 · Danh mục → Tổng quan → Về danh mục | Nút về dùng đường danh mục theo vai trò. Từ khóa, bộ lọc và lượt chuyển lưới/bảng nằm trong state của danh mục hiện tại. | Quay lại từ tổng quan mở lại danh mục với mặc định. Nếu muốn giữ vị trí cuộn và toàn bộ bộ lọc, cần chốt UX của nút **Về danh mục** so với điều hướng Back của trình duyệt. |
| B3 · Bản đồ → tất cả dự án / điểm đầu tuyến | HTML B có bản đồ nhiều dự án. PM13 mô tả `mapRoutes[].start`, `geometryVersion`, `roadSectionIds[]` và W39 cho tim tuyến hiện hành. Màn OfficeMap hiện yêu cầu một dự án và đọc `operations/routes`, `/routes/{routeId}`, `operations/defects` theo phạm vi đó. | Cần chốt nội dung chế độ tổ hợp với điểm đầu tuyến theo PM13, ghim lỗi từ nhiều dự án hay cả hai. Khác biệt này ảnh hưởng truy vấn, bộ lọc và cấp quyền hiển thị. |
| B3 · Bản đồ → lọc tuyến/lỗi, tải tiếp → Tim tuyến → Bản đồ | URL giữ định danh đã chọn. Bộ lọc nội bộ và các trang cursor chưa tải lại sau khi rời màn vẫn phụ thuộc kết quả đang có. Đoạn chọn ở Bản đồ là `roadSectionId`. Đoạn biên tập ở Tim tuyến có thể thuộc một bộ phân đoạn khác. | Phải QA cả dòng ngay trang đầu và dòng cần tìm hoặc tải tiếp. Có thể cần áp lại bộ lọc hoặc tải thêm để thấy bản ghi đã chọn. Cần chốt ngữ nghĩa chuyển trực tiếp từ đoạn bảo hành sang phân đoạn kỹ thuật trước khi thêm chọn tự động ở editor. |
| B3 · Bản đồ → chọn lỗi thiếu GPS / Tim tuyến → nhập hình học sai | PM13 chỉ dẫn đặt ghim khi tọa độ hợp lệ. FE làm rõ lỗi thiếu tọa độ trong danh sách và giữ bộ nhập/xác thực/đọc lại hiện có của Alignment. HTML B minh họa luồng nhập riêng với điểm chỉnh trực tiếp, dán GeoJSON, kiểm tra và trình duyệt. | QA danh sách/ghim với lỗi có và thiếu GPS, mở rộng/thu gọn, và dữ liệu nhập sai. Cần quyết định trước khi chuyển workflow lưu/kiểm tra/trình sang chuỗi mẫu HTML. |
| Giám sát · Nhân sự và Drone → popup hàng và hành động ghi | Mẫu SUP mở một popup chỉ có nhãn cùng dữ liệu minh họa. FE đang dùng luồng `/api/v1/users` và `/api/v1/drones` với form/thao tác riêng. PM13 ZIP không cập nhật hai nhóm endpoint này. | Giữ các trường, trạng thái, lý do, đọc lại và quyền hiện có. QA với tài khoản Giám sát và kiểm tra hủy, trạng thái rỗng/lỗi và khôi phục khi ghi không rõ kết quả. |

## Kiểm chứng

- Tự rà lần 1 theo HTML B/SUP và B2–B3. Lần 2 đối chiếu kiểu dữ liệu, phạm vi dự án, vai trò và xử lý popup/trở lại với luồng hiện có.
- Kiểm tra TypeScript bằng `node ./node_modules/typescript/bin/tsc -b` thành công. QA trình duyệt, backend và Vercel thuộc lượt kiểm chứng của người phụ trách live QA.
