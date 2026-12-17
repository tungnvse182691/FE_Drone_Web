# PM29 · Bản đồ, Case và ảnh Report

Nhánh anh, mốc 1da39eb9 cộng thay đổi cục bộ. Mẫu minh họa chỉ trích các trường liên quan. OpenAPI bổ sung có 10 đường dẫn. A là `/api/v1`, P là `A/projects/{projectId}`, C là `A/cases/{caseId}`.

## C01 · Điều phối SUP và bề rộng theo phiên bản

SUP chọn Report rồi gọi W07 `GET C/routing?reportId={reportId}`. Ví dụ trong candidates[] có `{"projectName":"Dự án A","roadSectionCode":"Đ01","roadSectionName":"Đường A","routeId":"22222222-1111-4111-8111-111111111111","routeVersionId":"22222222-1111-4111-8111-111111111111","eligible":true}`. BE bổ sung tên, roadSectionId và routeVersionId. Nối bằng **projectId + roadSectionId + routeVersionId** với features[].properties của `GET A/company/road-map?bbox=106,10,107,11&includeHistorical=true`. W07 dùng cùng UUID phiên bản đoạn cho routeId và routeVersionId. W39 dùng UUID tuyến Crew R4 riêng. Giữ reportId và evaluationVersion cùng lần đọc. Đổi Report phải đọc lại W07. Không tự tính eligible.

Dùng ba khóa trên gọi `GET P/road-sections/{roadSectionId}/versions/{routeVersionId}/geometry`. Nếu đã biết bộ phân đoạn cùng phiên bản, `GET P/geometry-package?routeVersionId=…&segmentSetId=…` có cùng dữ liệu trong route. `GET P/road-sections/{roadSectionId}/versions/{routeVersionId}/segment-sets/{setId}` đọc bộ phân đoạn. Bề rộng lấy ở hình học.

```json
{"stationOriginMeters":1000,"wgs84Centerline":{"type":"LineString","coordinates":[[106.7,10.77],[106.701,10.77]]},"widthProfile":[{"fromOffsetMeters":0,"toOffsetMeters":50,"widthMeters":3},{"fromOffsetMeters":50,"toOffsetMeters":109,"widthMeters":4}]}
```

Offset tính bằng mét từ đầu tim theo chiều tăng thứ tự đỉnh. Ví dụ không hiệu chỉnh lý trình thì offset 50 ứng với lý trình 1050. Tôn trọng chainageCalibration nếu có. WGS84 theo [kinh độ, vĩ độ], metricCenterline theo engineeringSrid. Mỗi mép mở cách tim nửa widthMeters. Ví dụ phiên bản cũ rộng 3 m thì giữ nguyên 3 m kể cả khi W39 trả 5 m. Nếu metadataStatus là LEGACY_INCOMPLETE, thiếu widthProfile hoặc chưa nối đúng phiên bản thì chỉ hiển thị dữ liệu có thật và giữ ghim Report.

Với nháp, GET `P/road-geometry-drafts/{draftId}` hoặc `P/road-sections/{roadSectionId}/geometry-drafts/{draftId}` có widthProfile trước bước phân đoạn. POST cùng đường dẫn thêm `/preview`, gửi If-Match bằng ETag vừa đọc. GeometryPreview có metricCenterline và wgs84Centerline khi có dữ liệu, không lặp widthProfile. Ghép đúng draftId và ETag. Nháp thiếu bề rộng phải báo thiếu.

## C02 · Mật độ

W16 `GET P/routes/{routeId}/density?from=2026-12-16&to=2026-12-17` tính ngày 16 theo UTC+7, từ 00 giờ đến trước 00 giờ ngày 17. Lấy thời điểm xác nhận đầu tiên từ audit, dùng reportedAt nếu thiếu. BE bổ sung geometryVersion để đối chiếu W39. Ví dụ `{"geometryVersion":"g1","distinctCount":1,"points":[{"defectId":"33333333-1111-4111-8111-111111111111","point":{"longitude":106.7,"latitude":10.77,"accuracyMeters":2},"weight":1,"severity":"HIGH"}]}`. Mỗi lỗi thuộc tuyến xuất hiện một lần, point có thể null. W16 chỉ lọc ngày toàn tuyến. Với lọc loại, mức, trạng thái, đoạn, dùng `GET P/operations/defects?routeId=…&severity=HIGH&status=VERIFIED` và duyệt đủ trang. Danh sách lọc theo reportedAt nên tổng có thể khác W16. Giữ lỗi thiếu GPS trong danh sách.

## M01 và M02 · Bản đồ nhiều dự án

PM chỉ thấy dự án được phân công còn hiệu lực, SUP theo phạm vi tổng quan. Bỏ projectIds để dùng toàn phạm vi, lặp projectIds hoặc routeIds tối đa 100 UUID mỗi loại. Bắt buộc bbox tây,nam,đông,bắc trong WGS84, tối đa 10° mỗi chiều, không qua kinh tuyến đổi ngày. Limit mặc định 25, từ 1 đến 100. Lọc vùng trước khi lấy trang, tiếp tục bằng nextCursor, giữ nguyên tham số. Đổi vùng, bộ lọc hay quyền thì bỏ cursor. asOf không khóa dữ liệu giữa hai lần gọi.

- M01 `GET A/projects/operations/defect-pins?bbox=106,10,107,11&status=VERIFIED&limit=2` trả items[] gồm projectId, defectId, defectCode nếu có, coordinates như [106.7,10.77]. Mặc định gồm VERIFIED, RESOLVED, CLOSED, loại REPAIR_PATCH và điểm không chiếu được lên WGS84. Sắp theo UUID lỗi.
- M02 `GET A/projects/operations/route-geometries?bbox=106,10,107,11&limit=2` trả tuyến R4 có tim giao vùng, theo projectId rồi routeId. Trả toàn tim, geometryVersion, sections[] như W39 và sourceCurrent. Bỏ qua bản chụp không đọc được. Nếu sourceCurrent=false, báo nguồn đã thay đổi. Không dùng thay W07 hoặc bản chụp W33. Mẫu JSON hai API nằm trong OpenAPI.

## C04, C05, C06 · Hàng chờ và ảnh

| GET | Phạm vi | sort |
|---|---|---|
| A/operations/routing-inbox | SUP, Report chờ điều phối | queuedAt, caseCode, reportCode, reportCount |
| P/operations/verification-inbox | PM, history=ACTIVE mặc định, HISTORICAL hoặc ALL, thêm ready=true hoặc false | queuedAt, caseCode, reportCode, reportCount |
| A/cases | PM truyền projectId, SUP có thể xem Case chưa giao | createdAt, caseCode, reportCount |
| C/reports | PM đúng dự án hoặc SUP, Report đang liên kết | receivedAt, reportCode |

Thêm Asc hoặc Desc, ví dụ `GET P/operations/verification-inbox?history=ACTIVE&ready=true&sort=reportCodeDesc&limit=2`. Hàng chờ mặc định thời gian tăng, Case và Report thời gian giảm. Cùng khóa dùng UUID để phân biệt. A/cases dùng pageSize, các API còn lại dùng limit. Tìm theo search là UUID hoặc mã đầy đủ. Đổi sort hoặc tìm kiếm thì bỏ cursor. reportCount tính liên kết Report đang hoạt động theo Case. Sắp theo mã cần cài DisplayCodes.

Ví dụ hai điểm sẵn sàng trong một Case trả `{"distinctCaseCount":1,"items":[{"ready":true,"reportCount":2},{"ready":true,"reportCount":2}],"nextCursor":null}`. ready xét từng điểm trước phân trang, lịch sử luôn false. distinctCaseCount đếm UUID Case duy nhất trên toàn bộ tập đã lọc. Một Case có điểm sẵn sàng và điểm chờ có thể xuất hiện ở cả hai tab. Không cộng hai tab hoặc coi một điểm sẵn sàng là đủ để kết luận Case. Tổng pm.verificationCases còn gồm Case chờ bằng chứng.

- Hàng chờ trả photoFileId, photoEvidenceId theo caseId và reportId, null khi thiếu ảnh riêng tư đã xác thực phù hợp. PM lấy ảnh đúng điểm xác minh, không dùng ảnh Report khác hoặc liên kết lịch sử.
- SUP chỉ dùng W41 `GET C/reports/{reportId}/files/{photoFileId}` khi Case chưa giao. Giữ nguyên contentUrl có proof và thêm `&thumbnail=true` để đọc WebP. Quyền có hiệu lực 10 phút, ràng buộc tài khoản và phiên bản, kiểm tra lại cả khi trúng cache. Nếu 503 thumbnail_unavailable có thể mở ảnh gốc bằng contentUrl còn hiệu lực. Khi mất quyền hoặc Case đã giao, bỏ ảnh.
- PM dùng `GET C/reports/{reportId}/evidence/{photoEvidenceId}/content` sau khi giao, kiểm tra quyền dự án và liên kết hiện hành. Đường này trả ảnh gốc. W35 chỉ dành cho bằng chứng hiện trường. Không lưu URL cố định.

## Kiểm chứng

89/89 kiểm thử BE cục bộ đạt trong nhóm PortfolioMaps, ReporterRoutingMap, CaseReportPreview, CaseReportDetails, B4SourceDecision, SandboxOfflineRouteCatalog và Huy01CaseSql. Đã kiểm tra lọc ready cả hai giá trị, ảnh đúng Report, đếm Case, sắp xếp và đổi vùng khi có cursor. Chưa kiểm thử tải, Web thật, tạo ảnh WebP hợp lệ trên máy đích hoặc triển khai. M01/M02 đọc theo lô để lọc tọa độ. Ready có thể phải kiểm tra toàn bộ điểm có nguồn trong phạm vi lọc.
