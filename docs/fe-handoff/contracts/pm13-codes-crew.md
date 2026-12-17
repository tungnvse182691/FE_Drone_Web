# PM13 · Mã hiển thị cho Web và Mobile

Bổ sung cho B08/B09. UUID vẫn là khóa khi mở chi tiết, ghi dữ liệu và đồng bộ. Mã gồm đúng 5 ký tự thuộc `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. Quỹ mã là 33.554.432 tổ hợp cho mỗi loại trong một dự án. Case và Report có thể chuyển dự án nên mỗi loại có một quỹ chung. Giữ mã khi chuyển, mở lại, giao lại và thay đổi trạng thái. Dữ liệu cũ được cấp mã khi nâng cấp. Phản hồi phát lại đã lưu trước nâng cấp có thể thiếu mã, hãy đọc lại bằng UUID.

| Đối tượng | Trường trên danh sách | GET có search |
|---|---|---|
| Nhiệm vụ | taskCode | operations/tasks, me/crew-tasks |
| Chuyến bay | missionCode | operations/drone-missions, me/drone-missions |
| Lỗi | defectCode | operations/defects |
| Kết quả | resultCode | operations/results |
| Gói sửa chữa | packageCode | operations/packages |
| Hồ sơ | caseCode | cases, operations/verification-inbox |
| Phản ánh | reportCode | reports, cases/{caseId}/reports |

Đường operations trong bảng nối sau /api/v1/projects/{projectId}/, các đường khác sau /api/v1/. Không dùng mã hiển thị thay mã loại lỗi, đặc biệt trường defectCode trong hồ sơ sự cố Crew cũ. Chỉ dùng mã trên DTO đã bổ sung. Khi vắng mã, dùng nhãn nghiệp vụ. Không cắt UUID.

Web đọc operations/routes với heldByTaskCode và holds[].taskCode. Giữ holdingTaskId dạng UUID. Ví dụ “Tuyến đang bị giữ · Việc K7M3P”. Khi nhả khóa đọc lại tuyến. Sau 409 giữ nháp và tải lại nguồn theo quyền. Lịch dùng taskCode hoặc missionCode theo sourceKind.

Mobile mở W18/M06 qua /api/v1/projects/{projectId}/crew-tasks/{taskId} theo quyền, M16 qua /api/v1/projects/{projectId}/drone-missions/{missionId}. Mã chỉ hiển thị. Giữ nguyên các trường trong gói ký và khóa phát lại. Reporter chỉ đọc phản ánh của mình. Việc PM duyệt Fast Track chưa đủ để công khai ảnh.

## Kiểm tra chéo

1. PM giao nhiệm vụ. Đối chiếu mã ở tuyến giữ, danh sách, W18 và Crew. Tìm ?search=%20k7m3p%20&limit=2 với mã thực ở ngoài trang đầu. Đặt lại cursor khi đổi tìm kiếm. Tìm kiếm cũ có thể trả thêm dòng khớp tên. Chọn bằng UUID.
2. Đổi Crew trước khi nhận, gửi lại cùng lệnh và kiểm tra mã giữ nguyên. Khi tuyến được giải phóng, kiểm tra mã giữ biến mất và mã nhiệm vụ vẫn còn.
3. Operator đối chiếu M15/M16 với W32/W33. Tìm cùng mã trên hai dự án có quyền phải phân biệt bằng dự án, loại và UUID. Thu hồi quyền rồi tải lại, bỏ dữ liệu cũ.
4. Thử 390 px, mã thiếu, mã trùng giữa hai loại và từng vai trò ngoài quyền. Không tự mở dòng đầu.
