# PM13-D · Kết quả hiện trường và tiến độ từng Report

Bản làm việc trên nền `anh` tại `e74efeb3`. Giữ nguyên quyền và phân trang hiện hành.

## Thẻ kết quả

`GET /api/v1/projects/{projectId}/operations/results?limit=25` trả thêm các trường sau trên từng phần tử `items[]`. PM có thể lọc `canReview=true`. SUP chỉ xem Fast Track đã được chấp nhận, luôn có `canReview=false`.

- `revisionId` là mã phiên bản chính sách đã gắn với nhiệm vụ, cùng nguồn với W22. Không lấy phiên bản hiện hành của dự án để thay thế.
- `measurements` theo W22, ví dụ `lengthMm`, `widthMm`, `depthMm`, `volumeM3`. Giữ nguyên đơn vị và kiểu dữ liệu. Nếu thiếu thì hiển thị “Chưa có số đo”.
- `before[]` và `after[]` chứa cặp `fileId` và `sourceId` theo thứ tự ảnh từng nhóm. Chỉ dùng cặp đã khớp với `evidenceRefs`. Mảng rỗng thì bỏ ảnh. Không dùng `captureOriginId` làm `sourceId`.

Khi thẻ xuất hiện trên màn hình, dùng ảnh đầu mỗi nhóm cho ô xem trước. Gọi W35 `GET /api/v1/projects/{projectId}/evidence/{fileId}?sourceId={sourceId}`, thêm `&thumbnail=true` vào `contentUrl` đã chứa `sourceId` và `proof`, rồi tải với cookie hiện tại. BE trả WebP tối đa 640 × 640 px, giữ tỉ lệ. Khi mở ảnh gốc dùng nguyên `contentUrl`. Quyền và phiên bản nguồn được kiểm tra lại kể cả khi có ảnh đệm. Nếu gặp `503 thumbnail_unavailable`, hiển thị ô trống và cho phép thử lại. Nếu bị từ chối, bỏ ảnh và xóa blob khi đổi quyền hoặc dự án. Không tải W22 cho từng dòng.

## Tiến độ công bố

`GET /api/v1/cases/{caseId}/reports?limit=25` cho SUP hoặc PM có quyền với Case. Đọc `items[].progress` theo đúng `reportId` trên từng trang. Ví dụ sau khi W31 xác nhận đủ cho Report A, hai Report cùng Case có thể khác nhau.

| Report | publicStatus | completed | total | complete |
|---|---|---:|---:|---|
| A | REPAIRED | 1 | 1 | true |
| B | ACCEPTED | 0 | 0 | false |

`PROCESSING` là đang xử lý, `ACCEPTED` là đã tiếp nhận, `REJECTED` là bị từ chối và `REPAIRED` là đã sửa xong. Mẫu số bằng 0 nghĩa là chưa có tiến độ công bố hợp lệ, không tính phần trăm. BE kiểm tra lại công bố cho đúng người nhận và nguồn hiện hành như M13. Sau W31 hoặc gộp, tách Case, tải lại danh sách. Không suy trạng thái từ W46, không gọi lại W45. M13 vẫn dành riêng cho Reporter.

## Mã hồ sơ và phản ánh

Mỗi Case có `caseCode`, mỗi Report có `reportCode`. Mã 5 ký tự dùng cho hiển thị và tra cứu. BE cấp mã duy nhất theo từng loại trên toàn hệ thống vì hồ sơ hoặc phản ánh có thể chưa được phân dự án. Mã không đổi khi phân tuyến, gộp hoặc tách liên kết Report. UUID vẫn là khóa để gọi API. Khi chưa có mã, dùng nhãn loại đối tượng, không cắt UUID.

| Nguồn GET dưới /api/v1 | Trường và cách tra |
|---|---|
| `/cases`, `/cases/{caseId}` | `caseCode`. Danh sách hỗ trợ `search` bằng mã Case hoặc UUID. Giữ `projectId` và bộ lọc trạng thái theo quyền. |
| `/cases/{caseId}/reports` | Mỗi dòng có cả hai mã. `search` bằng mã hoặc UUID của Report đang liên kết. |
| `/operations/routing-inbox`, `/projects/{projectId}/operations/verification-inbox` | Cả hai mã, tìm theo mã Case hoặc Report. Giữ tìm kiếm theo đoạn UUID. |
| `/cases/{caseId}/routing`, `/cases/{caseId}/verification` | Mã Case cùng mã Report tương ứng. Khi xác minh, dùng `reports[].reportCode`. |
| `/reports`, `/reports/{reportId}`, `/me/reports/{reportId}/progress` | Reporter chỉ thấy `reportCode` của chính mình. Danh sách hỗ trợ `search` bằng mã hoặc UUID của Report. |

Ví dụ `GET /api/v1/reports?search=k7m3p&pageSize=2`. BE bỏ khoảng trắng hai đầu, không phân biệt chữ hoa thường và lọc trước phân trang. Đổi bộ lọc thì bỏ cursor cũ. Nếu nhiều kết quả, hiển thị danh sách để người dùng chọn.
