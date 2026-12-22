# Bàn giao logic nghiệp vụ RoadGuard Web cho Khoa

## Mốc nguồn

- Hoàng · `tungnvse182691/FE_Drone_Web` · `feature/roadguard-ui-performance` · HEAD `b40dfb93a1d2adf7ffe2c1f2eb0609990f39e8a6`.
- Baseline production đã xác minh qua lịch sử triển khai · `0080d1f3c2ee30a6bb03fbef0a270e65a2cac122`. Ngày 05/12/2026 giờ Việt Nam, bản này được đóng gói bằng `git archive` và triển khai bằng Vercel CLI. Báo cáo ghi API Vercel xác nhận alias production, trạng thái `READY` và metadata `roadguardCommit` đúng SHA trên `dpl_4K5zLi9wTjRQjvKc3vwANVG2Aypx`. Bản rollback được ghi là `1163026`, deployment `dpl_3S6Kno5HCSwxXtCiAfU9RxxFmr4P`. `447c7e0` là mốc lịch sử được ghi ở báo cáo tổng hợp. Alias Vercel hiện tại chưa được truy vấn lại trong lượt bàn giao. [Bằng chứng triển khai](ROADGUARD-PRODUCTION-ACCEPTANCE.md#kiểm-tra-production-sau-khi-triển-khai-0080d1f) · [Deployment](https://vercel.com/goat-hoang/roadguard-fe-drone-web/4K5zLi9wTjRQjvKc3vwANVG2Aypx) · [Mốc cũ](ROADGUARD-WEB-TONG-HOP.md)
- `git merge-base` trả đúng baseline, `git rev-list --left-right --count 0080d1f...HEAD` trả `0 105`. Phạm vi `0080d1f..b40dfb93` gồm 105 commit. Diff snapshot gồm 164 tệp, 8.393 dòng thêm, 1.423 dòng xóa, 110 tệp dưới `src/`.
- Khoa · `khoa025ne/FE_Drone_Web` · `feat/roadguard-v2-wave4-forms` · `010230d102a61f1bdfa9ca3c50d28f18a9fbc42d`. SHA lấy từ remote và đối chiếu bằng object Git local. Bảng sử dụng blob và source ở SHA đó. [Repo và nhánh Khoa](https://github.com/khoa025ne/FE_Drone_Web/tree/feat/roadguard-v2-wave4-forms)
- Hai thay đổi local có sẵn ở `tests/retentionHold.test.mjs` và `tools/check-project-server-facts.cjs` nằm ngoài snapshot bàn giao. Mức kiểm chứng trong từng mục lấy từ bằng chứng đã lưu trước yêu cầu dừng V3. [Nghiệm thu](reports/performance-v3/ACCEPTANCE.md) · [Tiến độ](reports/performance-v3/PROGRESS.md) · [Blocker](reports/performance-v3/BLOCKERS.md)
- Các đường dẫn API trong phần dưới dùng tiền tố `/api/v1`. Đối chiếu schema, quyền và header theo OpenAPI/spec 17_10 và các contract bổ sung đã có trong repo. Diff `docs/`, `src/store/`, `src/pages/(auth)/` và `src/api/versionEtag.ts` rỗng. [OpenAPI](docs/contracts/openapi.json) · [Spec 17_10](docs/specs/17_10/)

## Tổng hợp và thứ tự tích hợp

Có **8 bản sửa nghiệp vụ**, **18 bản sửa chức năng** và **1 thay đổi tích hợp API** cần chuyển hoặc đối chiếu trước khi áp dụng. Có thêm 5 mục để bảo toàn hành vi đã có hoặc đã tương đương ở Khoa (BL-07, FX-07, FX-12, FX-16 và FX-20). Trong 105 commit đã rà, **23 commit thuần hiệu năng** được loại hoàn toàn. Bảng chi tiết ghi phần loại của mỗi commit hỗn hợp. Có **1 nhóm giá trị hardcode/fallback giả** được loại khỏi Dashboard PM, xem HR-01. Hai phép tổng hợp sửa lại dùng dữ liệu thật và được thống kê riêng.

| Cụm | Các mục cần đối chiếu hoặc chuyển |
| --- | --- |
| Phiên, dự án, nhân sự, profile và ngoại tuyến | FX-01, FX-02, FX-03, FX-19 |
| Dashboard và báo cáo | BL-01, FX-04, BL-02 |
| Geometry, GIS, bảo hành, khảo sát và Drone | FX-05, BL-03, FX-06, FX-21, FX-22 |
| AI REAL và AI Video | BL-04, BL-05, FX-08, FX-09 |
| Hộp thư, Case, Matching và bằng chứng | FX-10, FX-11 |
| Nghĩa vụ nhận chuyển, thi công, phê duyệt và nghiệm thu | BL-06, FX-13, FX-14, FX-15, BL-08 |
| Độ phủ, biên bản, căn cứ lưu trữ và export | FX-17, API-01, BL-09, FX-18 |

1. Bắt đầu bằng phạm vi phiên, danh mục dự án và kiểm bối cảnh dự án. Giữ scope theo epoch, actor, role, project và theo ID/version hoặc tham số đọc riêng của tài nguyên.
2. Sau đó xử lý AI theo thứ tự khóa khảo sát/dataset/work/job/attempt, đọc đủ ID, xác thực facts/decision, rồi xử lý frame. Chạy lại quyền đọc và quyền quyết định riêng cho PM/Sup.
3. Tích hợp geometry rồi mới áp dụng scope và hạn bảo hành cho form khảo sát. Giữ logic chọn `warrantyId` của Khoa.
4. Tích hợp lifecycle nghĩa vụ nhận chuyển trước khi mở Crew, lịch sử và evidence trong Normal/Fast Track/nghiệm thu. Chủ dự án gốc và dự án chịu trách nhiệm hiện tại là hai tham chiếu riêng.
5. Hoàn thiện số liệu Dashboard, tệp, hồ sơ cá nhân, ngoại tuyến, retention và hủy export. Chạy checklist role và ca đổi phạm vi trước khi thực hiện lệnh trên fixture được phép.

Các snippet ghi phần logic trọng yếu theo source. Dấu `…` biểu thị phần kiểm tra hoặc mapping xung quanh còn ở tệp được dẫn. Áp dụng vào service/hook tương ứng của Khoa. Các mã `BL`, `FX` và `API` đại diện cho bản sửa nghiệp vụ, bản sửa chức năng và thay đổi tích hợp API. Những mục cùng code gốc được nhóm theo tiêu chí nghiệm thu độc lập.

## Phiên, dự án, nhân sự và ngoại tuyến

### FX-01 · Khóa danh mục dự án theo phiên và kiểm danh sách phân trang

**PM/Sup · `9496d74d`, `ba68b30f`, `cfa93db9`.** `src/api/services/projectCatalog.ts::projectCatalogOptions/readProjectCatalog` và `projectService.fetchProjectCatalog`. Trước đây các caller tự đọc `GET /projects`, một số chỉ kiểm `items` và cursor lặp. Reader cuối kiểm phiên đã xác thực theo epoch/ID/role trước và sau lượt đọc, kiểm định dạng cursor và từ chối ID rỗng/trùng không phân biệt hoa thường. Response dùng `items[]`, `nextCursor`, `asOf` và trường PM chính nếu có. Đưa kiểm tra này vào reader phân trang của Khoa. Giữ lỗi riêng theo từng màn và giá trị metadata thật.

```ts
// Trước
rows.push(...data.items); cursor = data.nextCursor || undefined
// Sau
if (!projectId || ids.has(projectId)) throw new Error('Danh sách dự án thiếu hoặc trùng ID.')
ids.add(projectId); items.push(item)
```

**Khoa · PARTIAL.** Có reader nội bộ trong `projectService.ts` và lớp đọc riêng theo tính năng. Snapshot Khoa thiếu `projectCatalog.ts` của Hoàng. **Kiểm** PM/Sup chỉ nhận project trong quyền, trang thứ hai trùng ID hoặc cursor sai báo lỗi, đổi tài khoản giữa hai trang bỏ dữ liệu cũ. **Bằng chứng** Test `officeWarmup` và runtime danh mục PM/Sup. Các ca thay đổi quyền thật vẫn mở.

### FX-02 · Xác minh tài khoản và vai trò của hồ sơ cá nhân

**PM/Sup · `2161bb1e`, `eabb0bae`.** `src/api/services/profileService.ts::profileQuery/getProfile`, `src/components/common/UserProfileModal.tsx`, `src/pages/(pm)/ProfilePage.tsx`. Trước modal và trang đọc profile độc lập. Hoàng kiểm bối cảnh trước/sau và kiểm `GET /profile` trả `userId`, `roleCode` đúng phiên trước khi cập nhật form. Truyền signal vào phần đọc bổ sung `GET /projects`. Khi chuyển tài khoản hoặc đóng modal, giữ vòng đời form riêng. Giữ cơ chế ghi profile, đối chiếu lệnh và phần giao diện ở Khoa.

```ts
// Trước
const profile = await profileService.getProfile()
// Sau
const profile = await profileService.getProfile(signal)
if (!current() || profile.userId !== id || profile.roleCode !== role) throw new Error('Hồ sơ trả về không khớp phiên hiện tại.')
```

**Khoa · PARTIAL.** `profileService.ts` trùng baseline Hoàng, phía Khoa có modal và route profile riêng. **Kiểm** giữ response PM rồi login Sup và thả response, form chỉ nhận hồ sơ Sup. Trường role thiếu/sai hiện lỗi đọc. **Bằng chứng** Regression scope. Lượt kiểm modal đang chờ trên preview gặp reset trước TLS.

### FX-03 · Giữ lỗi đọc và lựa chọn đúng dự án ở Ngoại tuyến

**PM/Sup theo quyền màn · `ba68b30f`.** `src/pages/(pm)/OfflineCoordination.tsx::OfflineCoordination`. Bản cuối xác định dự án từ danh mục của phiên, và tách lỗi danh mục với lỗi đọc `offlineCoordinationService.list(projectId, kind, signal)`. Khi actor/epoch/project/kind đổi, bỏ chi tiết và pending UI cũ, hủy GET chi tiết của scope cũ. Giữ journal thực hiện lệnh, nút đọc lại và quyền replay hiện tại. Lớp đọc Khoa có thể tiếp tục dùng local state.

```ts
// Trước
const [projectId, setProjectId] = useState('')
// Sau
const projectId = projects?.find(project => project.id === projectSelection)?.id ?? projects?.[0]?.id ?? ''
```

**Khoa · DIFFERENT.** Điểm tích hợp `OfflineCoordination.tsx` và `offlineCoordinationService`. **Kiểm** 403, danh mục rỗng và response cũ khi A → B phải cho ba kết quả riêng. Lỗi đọc không làm chạy fallback ghi. **Bằng chứng** T27 đọc alias, đúng project và reconnect trên hai vai trò. Conflict/replay cần fixture.

## Dashboard và số liệu báo cáo

### BL-01 · Tổng hạng mục và khiếm khuyết trên Dashboard PM

**PM · `1e52f5bc`, `9fd9b22a`, `3acd6051`.** `src/api/services/dashboardService.ts::dashboardRepairBatch`, `src/api/services/proposalReadModel.ts::presentProposalPackage` và `src/pages/(pm)/PMDashboard.tsx`. Trước đây tiếp nhận `defect_count`/`total_items` từ mapper gói cũ. Bản cuối xác nhận danh mục `GET /projects/{p}/repair-packages`, đọc đủ `GET /projects/{p}/repair-packages/{packageId}/items` cho từng hàng hiện, ghép kế hoạch `GET …/planning` riêng. Dùng `pkg.id`, `pkg.version`, `pkg.defectId`, item `defectId` và trạng thái có thật. Thống kê tổng số gói từ danh mục đã xác minh. Khi item chưa đọc xong chỉ hiện trạng thái tải hoặc lỗi của hàng. Quy tắc sau phải giữ tổng khiếm khuyết phân biệt và số hạng mục độc lập.

```ts
// Trước
defect_count: p.defect_count, item_count: p.total_items
// Sau
defect_count: new Set([row.pkg.defectId, ...row.items.map(item => item.defectId)].filter(Boolean)).size,
item_count: row.items.length
```

**Khoa · PARTIAL.** `dashboardService.ts::getPMDashboard` vẫn hiện có, cần đối chiếu mapper gói của Khoa rồi áp dụng công thức ở hàng dashboard. **Kiểm** gói có nhiều item cùng nguồn, một item có Defect khác, item/plan lỗi hoặc chưa tải, trạng thái hỗn hợp. **Bằng chứng** `dashboardProjectScope.test.mjs` và đọc Dashboard → Gói sửa chữa. Chưa nghiệm thu tập hồ sơ đủ mọi trạng thái.

### FX-04 · Dashboard PM đọc độc lập và phân biệt chưa biết với số 0

**PM · `3acd6051`, `9fff0303`, `ba68b30f`.** `PMDashboard.tsx`, `dashboardService.getSurveyPlanCount/getPendingAIDefectCount`, `OperationalClocksWidget.tsx` và `caseInboxQueries.ts`. Trước `getPMDashboard` trả tổng kết sau tất cả nguồn và khởi tạo nhiều số bằng 0 khi lỗi. Dùng dữ liệu đã đọc của từng nguồn, hiển thị lỗi/retry tại phần tương ứng và giữ dấu chưa biết cho KPI thiếu nguồn. Kế hoạch chỉ tính PLAN theo dự án. Case chỉ đếm danh sách đủ phạm vi với lọc phản ánh công dân. Clock giữ cảnh báo thiếu trang từ `continuation` trong `GET /projects/{p}/clocks?limit=100`. Pending AI giữ nguồn nghiệp vụ cũ và predicate `status === 'PENDING'`.

```tsx
// Trước
const citizenCases = casesR.status === 'fulfilled' ? casesR.value.filter(hasCitizenIntake) : []
// Sau
const citizenCaseCount = caseList.data?.partial ? undefined : caseList.data?.items.length
```

**Khoa · PARTIAL.** `getPMDashboard` và các widget có xử lý lỗi riêng. Cần áp dụng dữ liệu thiếu và trạng thái tải cho từng chỉ số trên bố cục Khoa. **Kiểm** chặn nguồn AI hoặc một scope Case, giữ kế hoạch/clock/gói còn đọc được. CSDL thật rỗng hiện 0 khi API đọc đủ. **Bằng chứng** `dashboardProjectScope` và báo cáo Dashboard từng phần, ca upstream reset chưa đủ nghiệm thu toàn bộ.

### BL-02 · KPI hạng mục Supervisor đòi dữ liệu đầy đủ

**Supervisor · `76c46fd9`, `cb86a938`.** `src/pages/(sup)/SupDashboard.tsx`, `src/pages/(sup)/risk-analytics/reportOverviewMetrics.ts::readRepairItemCounts/readStatusCount`, `src/api/services/supDashboardService.ts`. Bản cũ gom metric các dự án trước khi kiểm độ đầy đủ từng dự án. Dùng `GET /projects/{p}/reports/summary`, nhóm `metrics[]` có `code=repairItemsByStatus` và `dimensions.status`. Đòi dòng CONFIRMED và các bucket khả dụng/hợp lệ theo `readStatusCount`, bác status trùng. Cộng kết quả chỉ khi mọi project trong scope có bộ đếm hợp lệ và catalog đọc thành công. Nguồn chiều dài giữ `lengthAvailability`, `totalLengthMeters` và cờ thiếu coverage từ project overview. Đừng dùng chiều dài thiếu coverage làm tổng đủ.

```ts
// Trước
const confirmed = readStatusCount(repairMetrics, 'CONFIRMED')
// Sau
const confirmed = readStatusCount(rows, 'CONFIRMED')
if (confirmed === null || new Set(rows.map(row => row.dimensions.status)).size !== rows.length) return null
const total = rows.reduce((sum, row) => sum + row.value!, 0)
return { confirmed, other: total - confirmed }
```

**Khoa · MISSING** đối với phép kiểm từng dự án và status trùng. `SupDashboard.tsx` và `reportOverviewMetrics.ts` là nơi áp dụng. **Kiểm** một project/tất cả dự án, một project `PARTIAL`, thiếu CONFIRMED, trùng bucket, đủ tất cả và KPI chiều dài thiếu route. **Bằng chứng** Regression `reportOverview.test.mjs`. Sup runtime đọc đủ tám project nhưng chưa đạt điều kiện Dashboard T2 về chiều dài/hạng mục. Chưa có chứng cứ đủ để kết luận BE sai cho mọi project.

## Tim tuyến, CRS, GIS, lịch khảo sát

### FX-05 · Dừng đọc và khóa lựa chọn tim tuyến đúng project, draft và version

**PM/Sup · `7e9bb8ab`, `3050db22`, `8cf8e101`.** `src/pages/(pm)/alignment/useGeometryReadModel.ts`, `src/api/services/alignmentService.ts::readProjectContext/fetchCrsProfiles/readConfirmedGeometry`. CRS theo project/epoch/retry. Hồ sơ trình theo lựa chọn draft. Hình học công bố theo project–roadSection–routeVersion. Bản cũ đọc lại CRS theo draft và GET geometry effect không nhận signal. Bản cuối dùng controller riêng theo từng vòng đời. Guard thêm generation, draft, road/version đang chọn và bỏ catch/finally cũ sau abort. Mutation và readback giữ luồng hiện có. API đọc `GET /projects/{p}/crs-profiles`, `/work-package`, `/road-sections/{roadSectionId}/versions/{routeVersionId}/geometry`. Kiểm ID và trạng thái xác nhận của hình học.

```ts
// Trước
void read(roadReference, versionReference)
// Sau
void read(roadReference, versionReference, controller.signal)
return () => { attempt.current++; controller.abort() }
```

**Khoa · PARTIAL.** `useGeometryReadModel.ts` và `alignmentService.ts` trùng baseline. Có một số guard/signal cũ. **Kiểm** A → B → A, đổi draft cùng project, đổi version lúc response trước đang chờ, rời Tim tuyến, thử lại lỗi CRS. Hiện geometry đúng pin và bỏ response cũ. **Bằng chứng** Sup đã hủy CRS/context khi đổi scope. Bản chặn GET confirmed geometry cuối có regression và runtime vướng WebSession.

### BL-03 · Hạn khảo sát từ work-package đã xác minh

**PM · `20a6d24e`, `f48a40a5`.** `src/api/services/projectServerFacts.ts::projectWarrantyDates/projectWarrantyWindow`, `surveyPlanningService.routes`, `alignmentService.readProjectContext`, `create-survey/CreateSurveyForm.tsx` và `types.ts`. Bản cũ dùng `useWarrantyWindow` đọc toàn bộ project facts ở effect riêng. Bản cuối lấy cùng `GET /projects/{p}/work-package` đã kiểm `projectId` dùng cho route. `warranties[]` phải hợp lệ. Chỉ một hồ sơ `scope=PROJECT` với `warrantyId` và ngày bàn giao, bắt đầu và kết thúc hợp lệ mới tạo cửa sổ tổng quát. Không có hồ sơ, có nhiều hồ sơ, thiếu metadata hoặc ngày sai chuyển sang `unknown` và nêu lý do. Khoảng ngày dùng timezone Việt Nam theo utility hiện có. API ghi PLAN/TASK giữ schema và tham chiếu của nhánh đích.

```ts
// Trước
const warranty = useWarrantyWindow(currentProject?.parentProjectId)
// Sau
const warrantyWindow = projectWarrantyWindow(context.warranties)
// Gắn vào route được xác minh, form đọc currentProject.warrantyWindow.
```

**Khoa · CONFLICT phần chọn nguồn.** `CreateSurvey.tsx` đã có selector `warrantyId` và hợp đồng chọn phạm vi PROJECT/ROAD theo route. `useWarrantyWindow` và `projectServerFacts.ts` vẫn có nguồn cấp dự án cũ. Tích hợp cách đọc và kiểm scope cho cửa sổ tổng quát. Nếu Khoa dùng hồ sơ do người dùng chọn thì giữ giới hạn từ chính hồ sơ đó, giữ `warrantyChoice` và `usesSelectedWarranty`. **Kiểm** một PROJECT, chỉ hồ sơ tuyến, nhiều PROJECT, ngày sai, route lịch sử và khôi phục lệnh đang chờ có `warrantyId`. **Bằng chứng** PM Kênh Đông đối chiếu cùng giá trị `max` và regression `surveyWarrantyWindow.test.mjs`. Ca ghi còn mở.

### FX-06 · Bỏ lượt đọc geometry, segment-set và Operator của form khảo sát cũ

**PM · `830cf474`.** `src/pages/(pm)/CreateSurvey.tsx`, `surveyPlanningService.routes/operators`, `segmentSetService.list/read`. Trước đây effect giữ cờ local nhưng GET và trang tiếp có thể chạy sau khi rời form. Luồn AbortSignal từ form vào GET danh mục, `work-package`, geometry theo version, segment-set qua mọi cursor và `GET /projects/{p}/members`. Kiểm signal/phiên giữa các bước, giữ geometry `COMPLETE`, set `PUBLISHED` đúng version, độ phủ cuối đối chiếu chiều dài và Operator theo membership dự án. Với GET thật sự dùng chung, chỉ dừng consumer cũ theo vòng đời query ở Khoa.

```ts
// Trước
await alignmentService.readConfirmedGeometry(project.projectId, road.roadSectionId, road.currentVersionId)
// Sau
await alignmentService.readConfirmedGeometry(project.projectId, road.roadSectionId, road.currentVersionId, signal)
signal?.throwIfAborted()
current()
```

**Khoa · PARTIAL.** `segmentSetService.ts` trùng baseline, `CreateSurvey.tsx` khác vì bao gồm bảo hành. **Kiểm** A → B → A, route placeholder, đổi PM → Sup, đóng form giữa cursor, response muộn, và consumer khác vẫn cần catalog. Mong đúng route/set/operator, không báo lỗi do hủy chủ động. **Bằng chứng** Playwright đã qua A → B → A, đóng form, đổi phiên và consumer chung. Cursor thật và ghi PLAN/TASK còn mở.

### FX-07 · Khóa dữ liệu bản ghi khảo sát theo pin lịch sử

**PM/Sup · `4d9e12ca`, `fab63a83`.** `src/api/services/surveyPlanningService.ts::describe/describeScopes`. Bản cũ GET geometry-package theo mỗi scope rồi đọc người thực hiện. Nếu triển khai đọc một snapshot cho nhiều scope, khóa bằng cặp `routeVersionId/segmentSetId` và vẫn đối chiếu từng dòng. `GET /projects/{p}/geometry-package?routeVersionId=…&segmentSetId=…` phải trả đúng project/version/set, set `PUBLISHED` hoặc `SUPERSEDED`, metadata `COMPLETE` và đủ đoạn đã lưu. TASK dùng `operatorId` đối chiếu `members` role OPERATOR, nhiều tên khác nhau báo lỗi. Các kiểm pin chính đã có ở baseline, điểm chuyển là bảo toàn chúng khi chuẩn hóa các scope lặp.

```ts
// Trước
const {data:p} = await apiClient.get(path, { params: { routeVersionId: scope.routeVersionId, segmentSetId: scope.segmentSetId }, signal })
// Sau
const p = packages.get(JSON.stringify([scope.routeVersionId, scope.segmentSetId]))
// Vẫn xác minh project, version, set và segments ở từng scope.
```

**Khoa · EQUIVALENT** về đọc đúng pin và Operator cơ bản. Kiểm lại `surveyPlanningService.describe` nếu có thay đổi cấu trúc đọc. **Kiểm** cùng tuyến hai set lịch sử, segment thiếu và hai tên Operator mâu thuẫn. **Bằng chứng** TASK Sup đọc đúng pin thực, regression pinned geometry. Lịch Ngày/Tuần/Tháng, sửa occurrence, đánh giá dataset và publish giữ các luồng đã có.

## AI REAL, dữ liệu phát hiện và video

### BL-04 · Không trộn phát hiện hoặc lệnh quyết định giữa các attempt AI

**PM/Sup · `28d11da2`, `1a2fef91`, `ec985951`.** `src/api/services/surveyService.ts::getReviewDetectionPage`, `src/pages/(pm)/drone-review/progressiveDetectionReview.ts::startMissionDetectionReview` và `useDroneMissionReview.ts`. Đọc `GET /projects/{p}/ai-jobs/{jobId}/detections?offset=…&limit=…`. So `jobId`, `attemptId` với work hiện tại đã xác minh. Kiểm page metadata, ID trùng/thiếu, confidence, offset/cursor theo hợp đồng. Nếu attempt đổi, hủy controller của attempt cũ, dọn rows/selected/error/pending theo phạm vi, đọc lại work và quay lại trang đầu. Đưa attempt/reload generation trong scope hiệu lực của selection/decision. Đảm bảo retry một candidate lỗi vẫn hoạt động trong attempt hiện tại. Dependency là source REAL đúng mission/project/task/dataset/work/job. Lệnh quyết định cũ vẫn cần readback, CSRF và khóa idempotency của nó.

```ts
// Trước
if (data?.jobId !== scope.jobId || data.attemptId !== work.currentAttemptId) throw new Error(…)
// Sau
if (data?.jobId !== scope.jobId || !data.attemptId) throw new Error(…)
if (data.attemptId !== work.currentAttemptId) throw new AiReviewAttemptChanged(…)
```

**Khoa · MISSING** đối với nhánh restart có kiểu lỗi riêng. `progressiveDetectionReview.ts` trùng baseline. **Kiểm** job đổi attempt giữa hai trang, ở GET facts hoặc sau khi mở deep link. Không giữ hàng/ảnh/bbox/ý định quyết định thuộc attempt cũ. Kiểm retry lỗi của một item không đổi attempt. **Bằng chứng** `aiProgressiveSession.test.mjs`, `aiProgressiveReader.test.mjs`. Runtime đã đọc đủ 252 ID ở một số lượt, chưa có ca đổi attempt thật trên cả hai vai trò.

### BL-05 · Chỉ kết luận REAL chưa có quyết định khi contract xác nhận rõ

**PM là nhánh thay đổi, Sup giữ quyền đọc · `d01b1d9a`.** `src/api/services/surveyService.ts::readCandidateState/buildDetectionItem`. Trước reader PM chi tiết lấy current decision riêng. Bản cuối chỉ dùng cặp null rõ ràng trong `GET /projects/{p}/ai-candidates/{detectionId}` khi là nhánh `real-review`, role `PROJECT_MANAGER`, mode `REAL`, schema `anh02.ai-candidate.v1` và facts khớp project/detection. Omit field, schema khác hoặc có disposition tiếp tục đọc `GET /projects/{p}/candidate-decisions?sourceKind=AI_DETECTION&sourceId=…`. Với quyền Sup, đọc decision theo `disposition.decisionId` và 403 là bị hạn chế đọc, giữ facts đã xác minh. Decision phải khớp source kind/id. Giữ readback lúc ghi ở đường riêng.

```ts
// Trước
await surveyService.getCurrentCandidateDecision(projectId, 'AI_DETECTION', detectionId, signal)
// Sau, trước nhánh gọi endpoint
if (mode === 'real-review' && user?.role === 'PROJECT_MANAGER' && facts.mode === 'REAL' &&
    facts.schemaVersion === 'anh02.ai-candidate.v1' && facts.disposition === null && facts.dispositionVersion === null) {
  return { facts, decision: null }
}
```

**Khoa · PARTIAL.** `surveyService.ts` đã có facts và current-decision, chưa có guard REAL trên cặp null. Chỉ áp dụng nếu Khoa cần hành vi suy ra trạng thái đã được hợp đồng bảo đảm từ facts. **Kiểm** null rõ ràng, omit, quyết định KEEP_NEW/LINK_EXISTING/REJECT, decision sai source, Sup 403, stale version và đọc lại sau lệnh. **Bằng chứng** Regression `aiProgressiveReader` và lượt PM đủ 252 facts với 7 current-decisions. Luồng quyết định ghi trên fixture còn mở.

### FX-08 · Deep link và handoff AI giữ đúng mission, work và candidate

**PM/Sup · `20891382`, `dcd6e1d2`, `f43ebc89`, `bc95690c`.** `src/pages/(pm)/DroneMissionAIReview.tsx`, `drone-review/aiReviewMissionQuery.ts`, `useDroneMissionReview.ts`, `progressiveDetectionReview.ts` và `surveys/AiRunTracker.tsx`. Nguồn chính là task + dataset của cùng project, rồi xác minh run/work/job trong `surveyService`. Nếu đọc lại từ màn tracker, snapshot phải cùng epoch/actor/role, project, mission, dataset, run, work, job và attempt nguồn. Khi mục được chọn chưa xuất hiện trong trang đầu, giữ candidate ID độc lập với danh sách đang tải, chỉ nạp facts đúng ID. Trạng thái sẵn sàng phân biệt trang đang đọc, lỗi từng candidate và đã đủ danh sách. Video buffering điều khiển ưu tiên nhưng không ngăn việc phát hiện scope/attempt. Không đưa scheduler hoặc cache vào nếu Khoa vẫn đọc từng màn độc lập.

```ts
// Trước
const mission = await surveyService.getSurveyById(surveyId)
// Sau, tại điểm nhận mission cho đường review
const decisionScope = `…:${surveyId}:${scopeRunId}:${scopeDatasetId}:${runScope?.workId}:${runScope?.jobId}:${attemptReload}`
```

**Khoa · PARTIAL.** Có tracker/review theo từng màn, thiếu `aiReviewMissionQuery.ts` ở đường tương ứng. **Kiểm** link có det ngoài trang đầu, đổi dataset hoặc job khi request treo, chọn candidate lúc các hàng còn tải, Back/Forward, F5 và source chưa có quyền. **Bằng chứng** `aiReviewMissionQuery` và `aiProgressiveSession`. Runtime PM có lần session 200 và đúng route nhưng 0 candidate sau 120 s, bottleneck chính xác chưa đủ chứng cứ. Performance `TARGET_NOT_MET` không thuộc nghiệm thu bàn giao.

### FX-09 · Seek đúng frame đã giải mã và khóa overlay theo lần chọn mới

**PM/Sup · `5ddc8c02` và `ea95e39`.** `src/pages/(pm)/drone-review/MissionViewport.tsx::seek/nextFrame/seeked/present`. Trước seek dùng đúng đầu cửa sổ timestamp làm browser có thể trình frame lân cận. Callback đang seek có thể cập nhật dữ liệu cũ. Bản cuối seek vào trong cửa sổ mili giây của timestamp tròn, giữ `expectedDetectionMs` đến khi khung hợp lệ, lưu frame trong khi seeking nếu phù hợp, xử lý seek cùng currentTime và chỉ publish từ nguồn/video key còn hiệu lực. Tính mốc bằng `Math.round((mediaTime - origin) * 1000)`. Ảnh fallback lấy file ID/version của đúng candidate. Chỉ vẽ bbox theo frame/source và dữ liệu GPS theo candidate. Chế độ auto-pause và chuyển thủ công phải xóa nội dung hình cũ theo vòng đời hiện tại. Video native dùng dữ liệu gốc/Range và clock hiện có.

```ts
// Trước
const target = origin + ms / 1000
// Sau, đích seek và logic chấp nhận khung hình
const target = origin + (detection ? ms + 0.5 : ms) / 1000
if (expectedDetectionMs !== undefined && ms !== expectedDetectionMs) return
if (origin === undefined || element.seeking) {
  if (expectedDetectionMs === undefined || origin === undefined ||
      Math.round((mediaTime - origin) * 1000) === expectedDetectionMs) frameDuringSeek = mediaTime
  return
}
```

**Khoa · PARTIAL.** `MissionViewport.tsx` có `requestVideoFrameCallback`, `expectedDetectionMs`, still fallback và xử lý `seeked`. Bổ sung guard/đích seek ở đúng vòng đời đó. **Kiểm** chuyển nhanh A → B → C, seek tiến/lùi và cùng thời điểm, đầu/giữa/cuối, pause/play, buffering, đổi video. Frame/bbox/GPS phải thuộc candidate hiện tại, media không xác minh được hiện ảnh đúng candidate hoặc trạng thái lỗi. **Bằng chứng** `tools/check-mission-viewport-streaming.cjs` có ca race và callback. T19 runtime 100% trên hai role chưa được xác minh.

## Hộp thư, Case và Matching

### FX-10 · Đọc quyết định phân loại từ snapshot Case đã xác minh

**PM/Sup · `5072c6f7`.** `src/api/services/triageService.ts::getCaseById/readCaseClassifications`, `src/pages/(pm)/ai-review/CaseClassification.tsx` và `DrawerDecisionForm.tsx`. Trước tab phân loại nhận ID rồi đọc mới Case. Bản cuối chỉ dùng lại snapshot có dấu xác minh nội bộ của phiên đọc. Nếu phiên khác, lấy lại `GET /cases/{id}` và kiểm ID/status/version/ETag cùng quyền PM. Đọc từng `GET /projects/{p}/defects/{id}` từ `defect_ids` của Case. Kiểm project/id/version và giữ rows thành công khi nguồn phụ lỗi. Tách lỗi theo Defect. Guard UI theo epoch, caseId, project, version, defect IDs. Quyết định REPORT sử dụng luồng baseline `0080d1f`, đọc giữ quyết định và ảnh dù GET Defect phụ lỗi, đối soát ghi vẫn yêu cầu đủ.

```ts
// Trước
const c = await this.getCaseById(caseId, signal)
// Sau
const c = snapshot[caseDetailSession] === session ? snapshot : await this.getCaseById(snapshot.id, signal)
const results = await Promise.allSettled(ids.map(/* đọc và xác minh từng Defect */))
```

**Khoa · PARTIAL.** `CaseClassification.tsx` trùng baseline, `triageService.readCaseClassifications(caseId, signal)` vẫn nhận ID. Điều chỉnh điểm truyền snapshot đã xác minh và error riêng. **Kiểm** hai Defect, một 403 hoặc 500, rồi đổi Case/phiên trước khi response trở về. Case/report/quyết định/ảnh hợp lệ vẫn hiển thị, lỗi gắn đúng Defect. **Bằng chứng** `caseVersionEtag.test.mjs` và fixture Sup có Case chưa gắn Defect. Runtime Case có Defect liên kết còn thiếu.

### FX-11 · Lỗi danh sách Case một phần và Matching theo từng Report

**PM/Sup đọc theo quyền, PM ghi theo quyền hiện có · `ba68b30f`, `9fff0303`, `0c54c6e3`.** `src/api/services/triageService.ts::getCases`, `caseInboxQueries.ts`, `useCaseIntake.ts`, `reportMatchingService.ts` và `ReportMatchingPanel.tsx`. `GET /cases` phân trang theo project/status, kiểm phạm vi từng item. Khi một scope lỗi giữ rows đã đọc và danh sách failure, kèm trạng thái partial. Matching giữ `reportId` làm khóa xuất kết quả/ lỗi, cùng project, source version và geometry version của luồng hiện có. Sau abort phải bỏ cả kết quả lẫn lỗi. Kiểm endpoint matching đang dùng ở Khoa trước khi áp dụng vì có thêm `possibleMatches`. Giữ ảnh/GPS theo đúng Report/ảnh đã chọn.

```ts
// Trước
for (const reportId of ids) { /* đọc và cập nhật lần lượt */ }
// Sau
if (!signal.aborted) onRead(reportId, value)
```

**Khoa · PARTIAL** về guard khi nhiều report. `reportMatchingService.ts` và `ReportMatchingPanel.tsx` ở đường cũ đọc riêng từng report, có contract matching riêng của nhánh. **Kiểm** hai Report có ảnh/GPS khác nhau, một GET matching lỗi, đổi Report trong lúc chờ, một scope Case 403. Cả dữ liệu và lỗi gắn đúng nguồn. **Bằng chứng** `reportMatchingGroup.test.mjs`, hai role đã mở ảnh của hai phản ánh và PM có hai trạng thái matching. Ca ghi ghép và nhánh Case/Defect giữ mở.

## FIELD, Normal, Fast Track, thi công và nghiệm thu

### FX-12 · Bản nộp FIELD chỉ đọc sau khi xác minh nhiệm vụ

**PM/Sup · `9a1d56ae`.** `src/api/services/fieldTaskReadService.ts::read/detail/history/submission`. Bản cũ đọc lịch sử rồi mới đọc bản nộp. Điểm cần giữ khi thay thứ tự đọc là xác minh `GET /projects/{p}/field-inspection-tasks/{taskId}` theo ID/project/ETag và chỉ dùng `latestSubmissionId` từ nhiệm vụ đó. Sau đó `GET …/history` và `GET …/submissions/{submissionId}` có thể thực hiện độc lập. Bản nộp lịch sử giữ taskId và submissionId của phiên bản được chọn. Khi nguồn thuộc nghĩa vụ nhận chuyển, dùng route source-tasks của hạng mục đã xác minh theo BL-08.

```ts
// Trước
const task = await this.detail(projectId, taskId, signal), history = await this.history(projectId, taskId, signal)
// Sau
const task = await this.detail(projectId, taskId, signal)
const [history, submission] = await Promise.all([
  this.history(projectId, taskId, signal),
  task.latestSubmissionId ? this.submission(projectId, taskId, task.latestSubmissionId, signal) : null,
])
```

**Khoa · EQUIVALENT** về thứ tự xác minh TASK và pin bản nộp. `fieldTaskReadService.read` ở Khoa đọc tuần tự. **Kiểm** ETag sai, latest null, lịch sử có phiên bản khác task, scope đổi. **Bằng chứng** `fieldTaskRead.test.mjs`, PM/Sup đã đọc lịch sử. Thay đổi tốc độ có thể bỏ.

### BL-06 · Xác minh nghĩa vụ nhận chuyển trên từng trang gói/hạng mục

**PM/Sup · `b80185af`.** `src/api/services/workflowCollection.ts::workflowCollection` và `repairWorkflowService.list/items`. Bản cũ bắt lỗi project khác, đọc lifecycle rồi bắt đầu lại danh sách với tập project gốc được phép. Bản cuối vẫn xác minh từng hàng ngoài scope, ngay trên trang đã nhận trước khi theo cursor kế. `GET /projects/{p}/lifecycle` phải có đúng project đích và responsibility hiện tại. Gói đối chiếu `packageId` và `originProjectId`. Hạng mục đối chiếu `currentRepairItemId`, `packageId`, obligation và project gốc theo `repairWorkflowService.validate`. Collection chung thiếu callback thì từ chối hàng ngoài project. Kiểm phiên/cursor/ID trùng. Scope endpoint luôn là project B nhận trách nhiệm.

```ts
// Trước
const rows = await workflowCollection(path, p, signal, allowedOriginProjects)
// Sau
if (transferred.length) {
  if (!verifyTransferred) throw new Error('Danh sách sai phạm vi dự án hoặc trùng bản ghi.')
  await verifyTransferred(transferred)
}
```

**Khoa · PARTIAL.** `repairWorkflowService.ts` và `workflowCollection.ts` trùng baseline, đã có đối soát cuối với lifecycle. Chuyển xác minh từng trang nếu thay đường đọc, giữ caller ngoài repair ở chế độ strict. **Kiểm** nhiều trang, hàng ngoài scope có/không có responsibility, sai package/current item, ID trùng, đổi account giữa hai trang. **Bằng chứng** `repairWorkflowCollection.test.mjs`. Runtime sáu dự án Sup không có hồ sơ nhận chuyển đủ fixture.

### FX-13 · Hủy đọc và giải phóng ảnh khi đổi nghĩa vụ

**PM/Sup · `5d5b7b0e`, `7f1c231a`.** `src/pages/(pm)/repair-proposals/ResponsibilityItemPanel.tsx::loadRows/loadItem/openImage`. Trước guard một số response bằng cờ hoặc giữ URL ảnh qua đổi scope. Bản cuối tách controller của lifecycle, item và ảnh theo `evidenceId`. Chỉ render lifecycle đúng epoch/project rồi tìm obligation có `currentProjectId` đúng dự án. Dưới cùng base `/projects/{p}/repair-packages/{packageId}/items/{itemId}`, giữ kết quả độc lập cho detail, `/planning`, `/source-defect`, `/history`. GET ảnh theo `contentPath` được Backend trả trong nguồn đang xem. Dừng GET cũ, revoke từng URL và clear state khi đổi item/project/phiên hoặc đóng. Giữ kiểm quyền server của từng lần đọc.

```ts
// Trước
const {data} = await apiClient.get(base + suffix)
// Sau
const {data} = await apiClient.get(base + suffix, { signal })
if (!signal.aborted) set({ status: 'ready', data })
```

**Khoa · NOT_VERIFIED** tương đương toàn luồng. Đường `ResponsibilityItemPanel.tsx` ở snapshot Khoa không chứa các guard được tra theo cùng tên. Khi port, tìm panel nhận chuyển và service lifecycle hiện dùng. **Kiểm** ảnh pending rồi đổi item, tải cùng ảnh hai lần, đóng trước blob, 403 từng nguồn. **Bằng chứng** `responsibilityEvidence.test.mjs`, fixture ảnh nhận chuyển thật còn mở.

### BL-07 · Crew Fast Track nhận chuyển phải khớp assignment nguồn

**PM/Sup đọc · `9d45e834`.** `src/api/services/fastTrackService.ts` đoạn đọc DispatchRepairItem/Crew. Bản cũ gọi lại detail hạng mục trước đối chiếu người thực hiện. Bản cuối có thể lấy detail đã xác minh trong cùng lượt, khóa bằng chính hàng chuyển giao đã dựng, rồi đọc TASK theo project gốc phù hợp. Giữ đối chiếu `currentBinding.taskId`, `assignmentId`, `policyRevisionId` khi có, và quyền membership Crew nguồn. Project chịu trách nhiệm B vẫn dùng cho detail hạng mục. Không gán Crew hiện tại hoặc Crew trùng tên khi không khớp binding. Giá trị `canAssign` vẫn theo `ReadyToAssign` hoặc journal đang đối soát.

```ts
// Trước
const item = await repairWorkflowService.detail(p, row.packageId!, row.itemId!, signal)
// Sau
const item = transferredDetails.get(row) ?? await repairWorkflowService.detail(p, row.packageId!, row.itemId!, signal)
```

**Khoa · EQUIVALENT** về đọc mới detail và kiểm binding cơ bản tại `fastTrackService.ts`. Giữ phép kiểm nếu dùng snapshot. **Kiểm** mismatch assignment, Crew hết quyền dự án gốc, journal đang đối chiếu và đổi phiên. **Bằng chứng** `fastTrackDispatchReads.test.mjs` từ chối binding sai và không giữ snapshot qua lượt sau. Runtime nhánh Crew nhận chuyển cần fixture.

### FX-14 · Đọc lại gói sau lệnh và ghép lịch sử đúng phiên bản

**PM/Sup tùy thao tác · `3b34f1c4`, `03375c29`, `b08ee5d2`, `ae34b308`.** `src/api/services/proposalReadModel.ts`, `repairQueryInvalidation.ts::invalidateRepairWorkflow`, `src/pages/(pm)/repair-proposals/PackageExecutionTimes.tsx` và `ProposalTableRow.tsx`. Khi dùng danh sách item đã đọc, khóa snapshot theo phiên/project/package/version. Bản cũ mở lịch sử lấy lại item mà không truyền version của gói đang xem. Bản cuối thêm `package_version`. Nếu thiếu version, đọc mới. Đọc `GET …/items/{itemId}/history` chỉ cho item đã xác minh. Giữ thứ tự và lọc lượt thi công như source chuẩn. Sau lệnh, hủy lượt cũ trước invalidation của mọi reader bị ảnh hưởng. `cancelRefetch:false` chỉ giữ lượt đọc mới đã bắt đầu sau bước hủy. Khoa có thể dùng các query key riêng và loại cơ chế chia sẻ nếu đọc mới đầy đủ.

```ts
// Trước
const items = await repairWorkflowService.items(projectId, packageId, signal)
// Sau
const items = packageVersion
  ? await queryClient.fetchQuery(repairPackageItemListQuery(actor, projectId, packageId, packageVersion))
  : await repairWorkflowService.items(projectId, packageId, signal)
```

**Khoa · PARTIAL.** Có `invalidateRepairWorkflow` và các caller ghi. Kiểm query `item/version` và các prefix thực tế ở repo Khoa. **Kiểm** sửa/giao trên fixture được cấp, có request đọc gói cũ đang chạy, mong version mới và trạng thái mới trên danh sách/chi tiết/nghiệm thu. **Bằng chứng** `packageExecutionTimes`, `repairWorkflowRefresh`. Runtime phần chính đã thấy gói đúng và trường hợp chưa có lượt thi công. Reconcile lệnh thật còn mở.

### FX-15 · Hủy lần mở chi tiết nghiệm thu đúng chủ sở hữu

**PM/Sup · `50203e44`.** `src/api/services/acceptanceService.ts::getAcceptancePackageById/getCaseItems` và `src/pages/(sup)/EvidenceCloseoutDetail.tsx`. Bản cũ có guard caller nhưng một số GET chi tiết không nhận AbortSignal. Bản cuối truyền signal đến `GET /projects/{p}/repair-packages`, danh sách item và history của lượt mở. Kiểm current trước khi gọi nhánh tiếp. Query danh mục/thành viên có consumer khác giữ vòng đời riêng, tránh hủy từ view đơn lẻ. Mutation, readback và guard quyền hiện có phục vụ quyết định PM/Sup.

```ts
// Trước
const hist = await apiClient.get(path)
// Sau
signal?.throwIfAborted()
const hist = await apiClient.get(path, { signal })
```

**Khoa · PARTIAL.** Có truyền signal ở một số đường `acceptanceService`. Đối chiếu vòng đời `EvidenceCloseoutDetail` trước khi nối signal. **Kiểm** rời detail sau khi danh sách gói gửi nhưng response chưa về, đổi item rồi trả lịch sử cũ. Không có GET con mới hay thông báo lỗi do hủy. **Bằng chứng** Chromium PM và Sup đã hủy GET khi rời detail, regression đã kiểm hai item với response muộn.

### FX-16 · Chi tiết nghiệm thu dùng đúng danh sách item đầy đủ

**PM/Sup · `f83be9c5`.** `acceptanceService.getAcceptancePackages/getAcceptancePackageById/getCaseItems` và `EvidenceCloseoutDetail.tsx`. Bản cũ tổng hợp và detail đọc danh sách riêng. Bản cuối truyền tiếp gói và collection item hoàn chỉnh từ cùng lượt GET theo package/project. Kiểm hết cursor, item thật trong scope và gói đúng ID, không lấy page preview cho panel nghiệm thu. Reopen hoặc đối soát gọi mới. Nếu kiến trúc Khoa giữ hai lần đọc, cả hai vẫn cần đầy đủ cursor và pin đúng gói.

```ts
// Trước
const items = await repairWorkflowService.items(projectId, packageId, signal)
// Sau
const items = alreadyRead ?? await repairWorkflowService.items(projectId, packageId, signal)
```

**Khoa · EQUIVALENT** về việc đi đủ collection ở đường `workflowCollection` thông thường. Đối chiếu thêm nhận chuyển theo BL-06. **Kiểm** package nhiều trang, item thứ hai chờ duyệt, mở lại và mất quyền. **Bằng chứng** Regression `acceptanceCrewRead`, cả hai role đã mở gói Confirmed thật và thấy nút bị khóa đúng trạng thái.

### BL-08 · Bản nộp, lịch sử và nguồn evidence nghiệm thu nhất quán theo item

**PM/Sup · `8346a9a9`, `8b099aa6`.** `acceptanceService.ts::getCaseItems/getSubmissionLineage`, `src/pages/(sup)/evidence-closeout/SubmissionHistoryPanel.tsx` và `EvidenceCloseoutDetail.tsx`. Bản cuối giữ history và bản nộp hiện hành đã xác minh từ cùng lượt mở, trong snapshot có epoch/actor/role/project/package/item. Chỉ dùng lại khi tất cả pin khớp. Khi chọn bản cũ, lấy `submissionId/taskId/attemptId` qua `intakeSubmissions/taskBindings/attempts` theo logic dòng lineage hiện có. Với dữ liệu nhận chuyển, `fieldTaskReadService.sourceTaskPath` dùng route `/projects/{p}/repair-packages/{packageId}/items/{itemId}/source-tasks/{taskId}/history` và `…/submissions/{submissionId}` cho nguồn ngoài project. Ảnh/số đo/decision phải theo đúng bản nộp. Giữ BEFORE, MEASUREMENT, AFTER theo purpose, và quyền hiện có. Decision PM/Sup phải được nối qua quan hệ bản nộp/attempt đã xác minh. Việc đúng lineage theo task/attempt và ba nhóm ảnh đã có trước baseline ở Hoàng. Điểm chuyển ở delta là guard nhất quán khi tái dùng snapshot và đường đọc mới khi retry.

```ts
// Trước
const {data} = await apiClient.get(historyPath, { signal })
// Sau
const data = sameLoad?.history ?? (await apiClient.get<RepairLineageHistory>(historyPath, { signal })).data
```

**Khoa · PARTIAL.** `SubmissionHistoryPanel.tsx` trùng baseline, `acceptanceService.ts` có cách tìm đồ thị lịch sử riêng. Đối chiếu tương quan task/attempt và nguồn nhận chuyển trước khi bật tái dùng. **Kiểm** một item có hai attempt/task, một bản chưa được PM đánh giá, đổi project và “Đọc lại”, ảnh đủ ba purpose nếu dữ liệu có. **Bằng chứng** `acceptanceCrewRead` và runtime bản nộp PM/Sup. Runtime đã thấy ảnh BEFORE/AFTER và hai số đo. Fixture chưa có MEASUREMENT và nhánh quyết định ghi.

## Độ phủ, biên bản, lưu trữ và xuất tệp

### FX-17 · Khôi phục lựa chọn phạm vi độ phủ từ snapshot server

**PM/Sup · `ba68b30f`.** `src/api/services/fastTrackService.ts::getRoadCoverage/getPolicies`, `src/pages/(pm)/fast-track/useFastTrackPolicy.ts::loadPolicyData`. `GET /projects/{p}/road-coverage` trả version/ETag và lịch sử thật. Mỗi lần áp dụng response đọc lại lựa chọn scope, dựng `coverageScopeView` từ `readFact/etag/coverageReadAt`. Policy `GET /projects/{p}/repair-policies/{drafts|revisions}/{id}` giữ cảnh báo khi discovery thiếu và truy vấn lại khi chọn “Đọc lại”/sau lệnh. Đọc policy/coverage phân biệt lỗi, và guard theo generation/epoch/project. Các luật draft/revision, stopConditions, provenance và pending intent nằm trước baseline.

```ts
// Trước
setRoadCoverage(cov.value)
// Sau
setRoadCoverage(readFact && etag ? coverageScopeView(readFact, etag, selected, coverageReadAt) : cov.value)
```

**Khoa · PARTIAL.** `useFastTrackPolicy.ts` trùng baseline và có cách đọc localStorage tại service. Nếu để service đọc mới mỗi lần thì giữ cách đó. Nếu snapshot có thể tái dùng, resolve selection lúc render và giữ readback thực. **Kiểm** đổi scope A/B cùng project, đọc lỗi chỉ policy hoặc coverage, xác nhận mới theo fixture được phép và giữ journal chưa rõ trạng thái. **Bằng chứng** runtime Fast Track cơ bản qua hai role, nhánh xác nhận mới/BE provenance còn mở.

### API-01 · Resume upload biên bản theo snapshot upload đã xác minh

**PM theo quyền tạo/gắn hồ sơ · `cbae5862`, `0d5dc235`.** `src/api/services/handoverUploadService.ts::stage`. Tạo qua POST `/uploads` hoặc `/projects/handover-upload-intents` theo scope hiện có. GET `/uploads/{id}` kiểm `id/fileId/version/ETag`. Tiếp tục PUT từng part chưa lưu theo lease có ETag. Sau PUT đọc phiên mới rồi cố định key/version cho POST `/uploads/{id}/complete` với `{parts,checksumSha256}` và If-Match mạnh. Lượt đang VERIFYING/VERIFIED không POST complete lại. Poll dùng snapshot có cùng data và ETag. Trả kết quả chỉ khi VERIFIED, giữ journal khi còn treo và báo dừng rõ với FAILED/REJECTED/EXPIRED/CANCELLED. PUT kho tệp giữ `credentials:'omit'`.

```ts
// Trước
let session = (await read()).data
// Sau
let snapshot = await read()
if (journal.completion && !journal.completion.acknowledged && !['VERIFYING', 'VERIFIED'].includes(snapshot.data.status)) {
  // POST với key/version đã lưu đúng lượt.
}
return { fileId: created.fileId, etag: snapshot.etag, sha256: sha, sizeBytes: file.size, fileName: file.name }
```

**Khoa · PARTIAL.** `handoverUploadService.ts` trùng baseline. Đã có journal và poll, chuyển đối soát bằng snapshot đồng nhất và guard VERIFIED khi quay lại cùng tệp. Áp dụng riêng logic, không mang `runOfficeWrite`. **Kiểm** mất mạng khi PUT part, mất receipt complete, GET yếu/mismatch ETag, retry cùng file, phiên đã VERIFIED, đổi account. **Bằng chứng** `handoverUploadResume.test.mjs` và `coverageDocumentUpload.test.mjs`, fixture upload runtime còn mở.

### BL-09 · Form căn cứ lưu trữ dùng snapshot mà người dùng đã xem

**PM/Sup theo quyền đọc/ghi màn · `af174dfe`.** `src/pages/(sup)/system-control/ProjectRetentionDetailModal.tsx`, `RetentionBasisForm.tsx` và `retentionService`. Bản cũ có lượt đọc lại tệp từ form. Bản cuối dùng `GET /projects/{p}/retention/files/{fileId}`, kiểm fileId, nhận `basisSnapshot/applicableObligations` và chốt snapshot khi mở form. Refresh ở modal không thay version, nghĩa vụ hay ý định đã chọn trong form; đóng/mở để nhận snapshot mới. Ghi `PUT /projects/{p}/retention/files/{fileId}/basis` theo body/version/ETag contract đang có. Giữ 412 khi snapshot stale. Hủy GET khi đổi scope và bỏ lỗi do hủy.

```tsx
// Trước: form có effect nhận và cập nhật từ initialFile
// Sau: khởi tạo từ snapshot đã khóa lúc mở form
const [basisSnapshot] = useState(() => initialFile.basisSnapshot ?? null)
```

**Khoa · PARTIAL.** `RetentionBasisForm.tsx` đã nhận `initialFile` và có AbortController; vẫn cập nhật snapshot qua effect khi prop đổi. Khóa nó theo lần mở, giữ form và API Khoa. **Kiểm** mở form, refresh modal cha, thay đổi version phía server trên fixture rồi submit. Snapshot cũ đi theo lệnh cũ và lỗi 412 hiện đúng. **Bằng chứng** `retentionHold.test.mjs` ở commit, runtime hai role đã thấy 50 tệp và căn cứ thật. Ghi xác nhận/phong tỏa còn mở.

### FX-18 · Hủy tải export khi rời dự án hoặc phiên

**PM/Sup theo quyền từng màn · `bb827e29`, `953eca88`.** `src/api/services/projectExportService.ts::content/manifest`, `src/pages/(sup)/research/TrainingExportPanel.tsx`, `risk-analytics/DossierMenuPanel.tsx` và `useRiskAnalyticsState.ts`. Bản cũ `content` thiếu signal của view. Bản cuối truyền signal qua GET `/projects/{p}/exports/{exportId}`, `/manifest`, `/content`. Kiểm đúng project/export, `SUCCEEDED`, chưa hết `expiresAt`, MIME/byte/digest theo manifest bằng kiểm tra sẵn có. Trả lỗi thực khi đang ở đúng scope. Đổi project/epoch, đóng panel hoặc chọn lượt tải mới hủy request, bỏ Blob/click download cũ. Giữ chọn export từ danh mục thật và phân biệt lệnh tạo job với tải kết quả.

```ts
// Trước
await apiClient.get(path, { responseType: 'blob' })
// Sau
await apiClient.get(path, { responseType: 'blob', signal })
if (signal.aborted || currentScope.current !== scope) return
```

**Khoa · PARTIAL.** `projectExportService.ts` trùng baseline, có manifest/hết hạn/digest; thiếu signal ở `content`. **Kiểm** hủy giữa metadata và manifest, hủy binary đang chạy, 403, hết hạn, sai digest và đổi phiên trước khi browser lưu. **Bằng chứng** `projectExportContent.test.mjs`. Runtime đã đọc danh mục thật, nhánh tệp còn hạn/manifest cần fixture.

### FX-19 · Hồ sơ nhân sự dùng đúng snapshot lịch sử phân công

**Supervisor · `12e2daad`.** `src/api/services/personnelDetailRead.ts::readPersonnelDetail`, `src/pages/(sup)/system-control/usePersonnelState.ts` và `UserDetailModal.tsx`. Bản cuối mang snapshot từ các trang `GET /projects/{p}/members?includeHistory=true`, cùng kết quả `GET …/primary-project-manager` khi có. Chỉ dùng cho lần mở lịch sử đầu nếu dự án, tài khoản nhân sự và completeness đã xác minh. Đọc mới khi chưa đủ trang hoặc bấm lại. Giữ phân công cũ, trạng thái còn hiệu lực và cảnh báo nguồn lỗi. Quyền sửa nhân sự/PM chính giữ điều kiện hiện có.

```ts
// Trước: lần mở Lịch sử luôn đọc thêm từng project
// Sau: chỉ dùng lịch sử đã đủ trang của lần mở hồ sơ, nếu thiếu tiếp tục GET.
```

**Khoa · DIFFERENT.** Có `personnelDetailRead.ts`, `usePersonnelState.ts` và `UserDetailModal.tsx` cùng tên nhưng blob khác. Đối chiếu điều kiện về completeness trước khi dùng snapshot. **Kiểm** nhiều trang, hết hiệu lực, mục trùng/mâu thuẫn, xem lại sau đổi quyền và lỗi 403 ở một project. **Bằng chứng** `personnelDetailRead.test.mjs` và runtime Sup đọc lịch sử từ hồ sơ. Ca thay đổi quyền cần fixture.

### FX-20 · Giữ dữ liệu đầu trang video khảo sát khi preview chưa thể phát

**PM/Sup · `d9db74d1`.** `src/api/services/sourceVideoService.ts::openPreview` và `src/pages/(pm)/surveys/SourceVideoPanel.tsx`. Khi preview đã READY, phát URL gốc của preview bằng player native. Lỗi media trả về thì giữ thông báo và cho đọc lại. Kiểm content reference và scope, giữ đường đọc có metadata khi thực hiện retry. Phần phát sớm và bỏ probe là hiệu năng, chỉ lấy kiểm tra trạng thái player khi Khoa dùng hành vi tương đương. Thời điểm và frame phục vụ AI làm theo FX-09.

```ts
// Trước: blocking Range probe trước khi trả media cho player
// Sau: dùng native media cho READY, kiểm lại ở đường retry của preview.
```

**Khoa · DIFFERENT.** Đối chiếu `sourceVideoService.ts` và `SourceVideoPanel.tsx` trước khi đổi hành vi retry. **Kiểm** READY, lỗi phát, retry, đổi video, Range và role không quyền. **Bằng chứng** `sourceVideoPreview.test.mjs` và preview khảo sát đã được kiểm đọc. Đây là mục bảo toàn hành vi, không tính là bản sửa chức năng bắt buộc.

## Các kiểm tra bổ sung trong diff

### FX-21 · Xác minh đúng gói GIS khiếm khuyết trước khi hiển thị

**PM/Sup · `2a49d611`.** `src/api/services/defectGeoService.ts::fetchProjectGeo/load`, dùng `triageGeometryService.routes/sets`. Bản cũ tìm route hiện hành và chọn set `PUBLISHED` đầu tiên. GET trả 400 hoặc 404 được chuyển thành `null`. Promise có thể được giữ theo project, route và set qua lần đổi phiên. Bản cuối kiểm actor/role/epoch trước và sau các GET, chặn khi phải đổi mật khẩu. Khi thiếu set được pin, đọc route hiện hành đúng version, tìm set đã công bố và chỉ resolve nếu xác định duy nhất. Nếu client đã pin set lịch sử, chấp nhận `SUPERSEDED` qua đúng tham chiếu ấy. Kiểm response trước khi chuyển tọa độ hoặc dựng hành lang. Giữ quy tắc chuyển UTM ở SRID `32648` và điều kiện lỗi API của caller.

```ts
// Trước
setId = (list.data?.items || []).find(i => i.status === 'PUBLISHED')?.id || ''
// Sau, khi resolve set
if (sets.length > 1) throw new Error('Có nhiều bộ phân đoạn đã công bố cho cùng phiên bản tuyến.')
// Sau, khi nhận gói hình học
const { data: pkg } = await apiClient.get(
  `/projects/${projectId}/geometry-package`, { params: { routeVersionId, segmentSetId }, signal }
)
if (pkg?.projectId !== projectId || pkg.route?.projectId !== projectId ||
    pkg.route?.routeVersionId !== routeVersionId || pkg.segmentSet?.id !== segmentSetId ||
    pkg.segmentSet?.routeVersionId !== routeVersionId ||
    !['PUBLISHED', 'SUPERSEDED'].includes(pkg.segmentSet?.status)) {
  throw new Error('Gói hình học không khớp dự án, phiên bản tuyến hoặc bộ phân đoạn đã công bố.')
}
```

**Khoa · PARTIAL.** `defectGeoService.ts` ở `010230d` đã dùng epoch và actor ID trong key, và xóa cache khi actor/role/epoch thay đổi. Vẫn tìm set bằng `find` và nhận gói hình học trước khi đối chiếu các pin trên. Trong loader Khoa, bổ sung xác minh lifecycle/scope và phân biệt metadata không có hợp lệ với lỗi API. Nếu giữ promise map của Khoa, kiểm scope khi promise giải quyết và trước lúc render. **Test tay.** Mở Defect có set lịch sử, Defect chỉ có routeVersionId khi một hoặc nhiều set đã công bố, và đổi phiên trong lúc GET. Mong chỉ hiện hành lang của đúng pin, set mơ hồ báo lỗi, response phiên cũ bị bỏ. **Bằng chứng.** Regression `tests/defectGeoCache.test.mjs`. Runtime sai pin và nhiều set chưa xác minh riêng.

### FX-22 · Làm mới lịch khảo sát sau khi gửi lệnh

**PM · `f4ec62d9`, `3acd6051`.** `src/pages/(pm)/CreateSurvey.tsx` và `src/api/services/surveyPlanningService.ts::invalidateSurveyLists`. Bản cũ chỉ invalidates query mission tổng. Bản cuối làm mới các nguồn phụ thuộc sau khi đã gửi lệnh, kể cả khi kế hoạch có thể đã được tạo nhưng assignment/readback lỗi. Đòi epoch hiện tại còn khớp rồi hủy GET danh sách project đang chạy và đánh dấu danh sách PLAN/TASK, missions và số kế hoạch Dashboard cần đọc lại.

```ts
// Trước
if (sentScope) void queryClient.invalidateQueries({ queryKey: surveyMissionQuery(actor).queryKey })
// Sau
if (sentScope && useAuthStore.getState().authEpoch === authEpoch) {
  invalidateSurveyLists(currentProject.parentProjectId)
}
```

**Khoa · DIFFERENT.** Snapshot Khoa có `CreateSurvey.tsx` với journal/warranty selector riêng và chưa có `invalidateSurveyLists` cùng tên. Nếu lịch hoặc Dashboard Khoa giữ snapshot, nối refresh vào nhánh hiện có đã gửi PLAN/TASK và giữ mọi key/payload/readback của journal. Dùng các key thật của Khoa hoặc đọc mới khi mở lại nếu view không có cache. **Test tay.** Trên fixture ghi được ủy quyền, mở lịch trước khi tạo, tạo PLAN rồi quay lại, và đối chiếu cùng trường hợp PLAN đã tạo nhưng bước assignment chưa rõ kết quả. Lịch và số kế hoạch đọc data mới. Nếu đổi tài khoản khi readback treo, phiên mới không bị refresh bởi lệnh cũ. **Bằng chứng.** Source và hồi quy reader khảo sát. Ca ghi thật chưa nghiệm thu.

## Hardcode, mock và fallback đã rà

| Mã | Giá trị cũ và ảnh hưởng | Điều kiện sau sửa |
| --- | --- | --- |
| HR-01 · FX-04 | Giá trị khởi tạo/fallback `0` ở các nguồn đếm Dashboard PM có thể biến lỗi tải thành số liệu thật | Chỉ hiện 0 sau khi đọc thành công và xác định không có bản ghi. Lỗi hoặc thiếu nguồn giữ trạng thái chưa đủ dữ liệu |
| HR-02 · BL-01 | Dashboard lấy tổng hạng mục và khiếm khuyết từ số liệu presentation khi chưa xác minh danh sách item | Tính hai số riêng theo danh sách hạng mục và nguồn khiếm khuyết đã xác minh |
| HR-03 · BL-02 | Phép cộng summary Sup có thể làm số liệu thiếu từng dự án trông như tổng hợp lệ của toàn phạm vi | Bảo toàn `AVAILABLE/PARTIAL` và thiếu dữ liệu. Tính tổng khi từng dự án đủ căn cứ |

HR-01 là một nhóm loại bỏ giá trị hardcode giả. HR-02 và HR-03 là sửa phép tổng hợp số liệu thật. Không tìm thấy commit chuyên xóa bộ mock/fake data. Nguồn `ai-mock-runs` hiện hữu của chỉ số PM được bảo toàn trong khoảng diff, vì thay nguồn sẽ đổi ý nghĩa KPI. Các số giới hạn phân trang hoặc tham số phát video không được tính là hardcode nghiệp vụ.

## API và contract cần đối chiếu khi tích hợp

| Cụm | API sử dụng lại | Căn cứ chấp nhận hoặc readback |
| --- | --- | --- |
| FX-01, FX-02, FX-19 | `GET /projects`, `GET /profile`, `GET /projects/{p}/members`, `GET /projects/{p}/primary-project-manager` | ID/cursor/actor/role, phân công đang hoặc đã có hiệu lực theo nguồn |
| BL-01, FX-04, BL-02 | `GET /projects/{p}/repair-packages` và `…/{packageId}/items`, `…/{packageId}/planning`, `GET /projects/{p}/reports/summary`, `GET /projects/{p}/clocks`, danh sách Case và PLAN | Đủ collection, đúng project, status và từng nguồn báo cáo |
| FX-05, BL-03, FX-06, FX-07, FX-21 | `GET /projects/{p}/work-package`, `…/crs-profiles`, `…/road-sections/{roadSectionId}/versions/{routeVersionId}/geometry` và `…/segment-sets`, `…/geometry-package` | PROJECT warranty duy nhất nếu áp dụng hạn tổng quát. Giữ cả routeVersionId và segmentSetId đối với hồ sơ lịch sử |
| BL-04, BL-05, FX-08, FX-09 | Các GET task/dataset/work/job, `GET /projects/{p}/ai-jobs/{jobId}/detections`, `…/ai-candidates/{detectionId}`, `…/candidate-decisions`, nội dung media theo reference server | Facts và quyết định chính xác theo attempt và nguồn. Quyền đọc PM/Sup, không nới quyền lệnh quyết định. Range native dùng media/frame gốc |
| FX-10, FX-11 | `GET /cases/{id}`, `GET /cases`, `GET /projects/{p}/defects/{id}` và matching hiện có theo Report | `TriageCase` snapshot đã xác minh ID/status/version/ETag. Lỗi enrichment gắn đúng Report hoặc Defect |
| FX-12, BL-06, FX-13, BL-07, FX-14 | `GET /projects/{p}/lifecycle`, danh sách repair package/item, `…/items/{itemId}/history`, `…/planning`, `…/source-defect`, `GET /projects/{p}/field-inspection-tasks/{taskId}` và readback hiện có | Project đang chịu trách nhiệm và project nguồn tách riêng. Pin `package_version`, item/binding/attempt và phiên hiện tại |
| FX-15, FX-16, BL-08 | Chi tiết gói, collection item, lịch sử, `…/items/{itemId}/source-tasks/{taskId}`, `…/history` và `…/submissions/{submissionId}` | Bản hiện hành và bản cũ có nguồn riêng. Dùng lịch sử/ảnh/số đo/decision đúng task và attempt, không đọc xuyên quyền qua project nguồn |
| FX-17, API-01, BL-09 | `GET /projects/{p}/road-coverage`, policy draft/revision, upload session/part/complete, file retention và basis | Giữ version và body đã chốt trước lệnh, trạng thái VERIFIED bắt buộc với upload, phân biệt xác minh nội dung của Sup với trạng thái lưu trữ |
| FX-18, FX-20 | `GET /projects/{p}/exports/{exportId}`, `…/manifest`, `…/content` và preview/source file có sẵn | Download đúng project, chưa hết hạn, kiểu nội dung/digest đúng manifest. Preview lỗi giữ retry và không gán tài liệu khác làm bằng chứng |
| FX-22 | Lệnh PLAN/TASK đã có và GET danh sách khảo sát, mission, Dashboard | Invalidate sau khi đã gửi. Readback riêng của lệnh vẫn quyết định trạng thái journal |

Diff OpenAPI/spec không có thay đổi. Thay đổi trên nằm ở cách dùng API và contract nội bộ FE. Kiểu `ProposalWorkPackage.package_version?: string` đến từ version của repair package, dùng để pin snapshot item trong FX-14. Giữ WebSession/CSRF, idempotency, If-Match mạnh, ETag đọc mạnh hoặc yếu khớp version, và readback như hai nhánh đang áp dụng. Đường upload qua URL lease giữ cơ chế xác thực riêng của kho tệp. Nguồn contract và recipe có trong repo. [OpenAPI](docs/contracts/openapi.json) · [FE API Catalog](docs/contracts/FE-API-CATALOG.json) · [Recipes W01–W10](docs/contracts/FE-W01-W10-RECIPES.md)

## Checklist nghiệm thu PM và Supervisor

| Cụm | PM | Supervisor | Dữ liệu hoặc kết quả cần đối chiếu |
| --- | --- | --- | --- |
| Đăng nhập, session, role | Login, refresh, đổi tài khoản, mở lại profile, forced password | Lặp trên tài khoản Sup và thử deep link PM | Cho response PM về sau khi đã login Sup. Profile/project/candidate cũ bị bỏ. Server vẫn là nguồn quyền và phiên |
| Dashboard | Đếm riêng gói, item, Defect, PLAN, Case và clock | Chọn một project và tất cả project | So response các GET. Project summary PARTIAL không được thành KPI toàn scope. Lỗi một nguồn giữ số liệu của nguồn khác |
| Dự án, geometry và GIS | A → B → A, chọn draft/version, đọc Defect theo pin | Đọc project, CRS, geometry đã công bố và set lịch sử | Project, section, route/version và set khớp. 403/lỗi DTO hiển thị lớp lỗi. Không gọi GET con khi scope đã hủy |
| Nhân sự | Đọc thành viên theo quyền, mở profile | Đọc lịch sử phân công và PM chính | Đủ cursor, đúng user/project, phân biệt việc được giao hiện tại với lịch sử |
| Khảo sát và Drone | Đổi route/segment/operator khi request treo, mở PLAN/TASK, đọc lại sau lệnh được cấp | Mở cùng bản ghi và lịch Ngày/Tuần/Tháng | Dùng đúng pin lịch sử và warranty đã chọn. Form Khoa giữ `warrantyId` và lệnh pending. Dữ liệu dự án cũ không render |
| Dataset, assessment, AI | Từ TASK/dataset sang AI REAL, deep link, đổi job/attempt, chọn khi facts đang tải | Cùng job với quyền đọc Sup | Dùng cùng fixture đủ 252 detections nếu có. Chọn ID ngoài trang đầu, F5, Back/Forward, giữ decision và ảnh đúng candidate |
| AI video | Chọn nhanh A → B → C, seek trước/sau, play/pause và đổi nguồn | Lặp trên cùng video | Decoded timestamp, frame/GPS/bbox thuộc selection cuối. Callback trước bị bỏ. Mốc đầu/giữa/cuối và buffering có kết quả riêng |
| Hộp thư và Matching | Mở Case nhiều Report, retry, kiểm quyền phân loại | Đọc quyết định và chứng cứ theo quyền | GET Defect hoặc một scope lỗi giữ dữ liệu đọc thành công và lỗi thật. Report/GPS/ảnh không bị ghép theo thứ tự |
| FIELD, Normal, Fast Track | Xem danh sách/hồ sơ, người được giao và lịch sử. Thử các lệnh hiện có trên fixture được ủy quyền | Đọc lịch sử, phê duyệt và thử truy cập lệnh trái role | Kiểm latest/history theo submission/task, đổi gói khi ảnh đang tải, không mở quyền. Lệnh stale phải bị từ chối và giữ journal |
| Bàn giao nghĩa vụ và nghiệm thu | Xem gói nhận chuyển và evidence đã xác minh | Đọc cùng nguồn, phê duyệt/nghiệm thu theo trạng thái | Fixture gốc A sang B, source-tasks, đúng binding, có nhiều attempt và đủ ba purpose. Đối chiếu quyết định đúng bản và quyền từng vai trò |
| Độ phủ, bảo hành, retention | Đọc phạm vi, mở tệp; kiểm resume upload có cấp quyền | Đọc scope, chọn căn cứ và xác nhận trên fixture được cấp | Thử hết hạn, lỗi verification, stale 412, đổi scope khi GET treo. Không đổi ý định đang đối soát |
| Báo cáo, risk, research, training, nhật ký và thông báo | Đọc theo project, lọc lại, tải tài liệu được quyền | Lặp theo quyền Sup và mở lịch sử | Đúng dataset/project và status export. Khi đổi project hoặc phiên trong lúc tải, không lưu tệp cũ. Lỗi dự án và catalog tách riêng |
| Ngoại tuyến | Đọc danh mục, đổi project, reconnect | Kiểm quyền đọc và chi tiết theo scope | Rỗng, lỗi và abort phân biệt được. Conflict, replay và thu hồi quyền cần fixture ghi/đổi quyền |

## Trạng thái còn mở

- Alias Vercel hiện hành chưa được truy vấn lại. Mốc `0080d1f` là deployment production mới nhất có bằng chứng trong lịch sử đã lưu. Phần runtime trong tài liệu là bằng chứng lịch sử của Hoàng. Snapshot phía Khoa được đối chiếu bằng source Git.
- Nghiệm thu AI T19 đúng frame 100% trên cả PM/Sup chưa đủ bằng chứng. Có ca PM session 200 vào đúng route nhưng không thấy candidate sau 120 giây. Ca đổi attempt thật, stale decision và thao tác ghi cần fixture. Các con số 252 là bằng chứng đọc trong một số run, không phải bảo đảm mục tiêu Full Data Ready.
- KPI Sup cần fixture bao phủ đủ chiều dài và đủ `repairItemsByStatus` của mọi project. Regression xác nhận xử lý dữ liệu thiếu. Runtime chiều dài/hạng mục chưa đủ kết luận cho mọi dự án.
- Các ca cần quyền hoặc fixture riêng gồm Case có Defect liên kết, nghĩa vụ nhận chuyển có Crew và evidence, bản nộp đủ `MEASUREMENT`, role thay đổi khi GET đang chạy, xác nhận độ phủ, phê duyệt/nghiệm thu, upload, retention write, export còn hạn/trùng digest và offline replay. Ưu tiên các case đọc trên dữ liệu hiện có trước các lệnh ghi.
- Hai vấn đề Backend từ báo cáo production vẫn là điều kiện môi trường. GET `/api/v1/projects/{projectId}/validation-runs` đã trả HTTP 405, cần Backend xác nhận route GET và contract liệt kê. Nguồn bảo trì cần metadata có thẩm quyền như `MAINTENANCE_BASIS` hoặc contract tương đương. `VERIFIED` chỉ chứng minh trạng thái lưu trữ/xác minh tệp. Correlation PM/Sup của HTTP 405 lần lượt là `7c0c8b17-d351-4464-b52b-ac5278b141c0` và `2a2cdb46-25dd-4517-8454-19b1a5cac7fe`. Sup đọc độ phủ Vinhomes HTTP 200 với nguồn HANDOVER và WARRANTY, correlation `5b8ba818-1339-4bfc-843e-c8099dad4ab8`. GET metadata tệp HTTP 200 và VERIFIED, correlation `c001315c-a1e8-4190-aefa-2440037c550d`. [Production acceptance](ROADGUARD-PRODUCTION-ACCEPTANCE.md) · [Blocker V3](reports/performance-v3/BLOCKERS.md)
- Những tính năng đã có tại `0080d1f` gồm lỗi GET Defect phụ của REPORT, weak ETag dùng đúng version, lineage `attemptId` và ảnh ba purpose ở gói sửa chữa, validation và journal Fast Track/Normal theo contract đã tích hợp. Chúng là điều kiện nền để nghiệm thu diff. Phần chưa cho thấy delta chức năng riêng gồm lời mời, quản trị Drone registry, thông báo, nhật ký và cấu hình training. Các entry traceability vẫn ghi các tệp đã thay đổi vì danh mục, bộ tải hoặc export.

## Thay đổi hiệu năng và UI loại khỏi bàn giao

- Route preload, warm-up theo vai trò, menu hover/focus, thứ tự đưa request vào scheduler, mức concurrency, retention TTL/stale/gc và cache chia sẻ chỉ phục vụ tốc độ.
- Chia bundle, lazy MapLibre, memo timeline/marker, tối ưu render, đo số lượng GET và số byte, connection pooling/TLS keep-alive, ưu tiên video/upload và giảm probe của preview.
- Các runner và báo cáo benchmark/nghiệm thu V3. Dùng regression và bằng chứng đã có làm tài liệu tham chiếu cho từng mục.
- Tệp UI có thay đổi chủ yếu về loading, kích thước phần tử, lazy mount hoặc bố cục. Khi các tệp này chứa lỗi nghiệp vụ được nêu trong bảng, chỉ port state/guard và dữ liệu tương ứng theo UI Khoa.
- Nhánh thử đọc hạn bảo hành riêng ở `20a6d24e` đã được thay bằng snapshot work-package ở `f48a40a5`. Điều kiện seek ở `5ddc8c02` được hoàn thiện bởi `ea95e39`. Cách đọc lại collection sau mismatch ở phiên bản trước `b80185af` và snapshot retention tự thay khi modal refresh trước `af174dfe` là hành vi cũ. Áp dụng source cuối ở các mục BL-03, FX-09, BL-06 và BL-09.

## Đối chiếu toàn bộ commit

Mỗi hàng ghi một commit trong khoảng `0080d1f..b40dfb93` theo thứ tự cũ đến mới. Số lượng theo nhóm gồm 39 `MIXED`, 30 `TEST_OR_DOCUMENTATION_ONLY`, 23 `PERFORMANCE_ONLY`, 11 `FUNCTIONAL_FIX`, 2 `BUSINESS_LOGIC`. Phần hardcode (HR-01) nằm trong commit hỗn hợp. Hai cột cuối mô tả phạm vi chuyển và loại của commit. Mã mục dẫn đến logic cuối, kể cả khi commit trung gian đã được thay thế.

| STT | SHA đầy đủ | Subject gốc | Loại | Logic bàn giao hoặc giữ khi áp dụng | Phần loại |
| ---: | --- | --- | --- | --- | --- |
| 1 | `9496d74d9b46926984650bafc36b882219fcb6e7` | perf(web): share project catalog and render project rows earlier | `MIXED` | FX-01 · kiểm danh mục và phiên | Cache dùng chung, hiện hàng sớm |
| 2 | `d9db74d1065ad171a1845c4ab151ad5946409e08` | perf(media): stream ready survey previews without a blocking probe | `MIXED` | FX-20 · giữ lỗi player và retry nếu đổi đường phát | Bỏ probe, phát preview sớm |
| 3 | `ba68b30ff082c468f42624a01f86a4d9d1437ecc` | perf(web): prepare PM and Supervisor menu data by session | `MIXED` | FX-01, FX-03, FX-04, FX-11, FX-17 · guard/lỗi/selection theo từng màn | Warm-up, query menu dùng chung, adapter nền |
| 4 | `ae34b30805caaacab23b771336bda64b99fe7739` | perf(repair): share package reads between proposals and acceptance | `MIXED` | FX-14, FX-16 · giữ pin gói và đọc lại sau mutation nếu dùng snapshot | Cache package và prefetch |
| 5 | `f4ec62d94211c050f2011e36474bd269d5313722` | perf(surveys): share per-project plan and task reads | `MIXED` | FX-22 · làm mới các nguồn khảo sát đã đọc | Dùng chung PLAN/TASK và danh sách mission |
| 6 | `533a4d6dab9c33185d8b5b4f33182a2d7ae78cba` | docs: record RoadGuard navigation and media benchmarks | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 7 | `3acd60517ebb156f2f84b2eff3fe687475f77cb0` | perf(dashboard): render PM data sections independently | `MIXED` | BL-01, FX-04, FX-22 · KPI độc lập và refresh chính xác | Chia tải Dashboard để render sớm |
| 8 | `9fff030382b45b02f622cb53c05d43dd9a3d71df` | perf(web): cap and share office warm-up reads | `MIXED` | FX-04, FX-11 · giữ lỗi Case một phần và trạng thái tổng | Giới hạn warm-up, chia sẻ GET |
| 9 | `65944d43dbf35141fed18953a271e75777124c63` | test(web): isolate query cache in AI service fixtures | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 10 | `8f24fb4c236ec3b9063ba062026b5c1fd4d599aa` | perf(web): prepare more primary office menu data | `PERFORMANCE_ONLY` | — | Bổ sung warm-up menu |
| 11 | `962103a343305ff3689a325116575b2e6a31bec8` | docs(media): diagnose AI video range and seek performance | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 12 | `e8ed71b068f017ac8a49c2ba47c62cf23d5f1e96` | docs(perf): record round 2 dashboard and navigation benchmarks | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 13 | `85bf060d0fcbde9d40820a1443c3373159465002` | perf(web): overlap independent reads and share project members | `PERFORMANCE_ONLY` | — | Song song nguồn độc lập, tái dùng membership |
| 14 | `023662d8371fa362b7da046a68f115e53f7def34` | perf(web): defer startup code and load maps on demand | `PERFORMANCE_ONLY` | — | Lazy loading, tách startup và bản đồ |
| 15 | `59fcca639978d2107acfb03326a738ee9778be84` | perf(ai): reuse timeline markers across playback updates | `PERFORMANCE_ONLY` | — | Memo timeline marker |
| 16 | `155f03a4f65aea332ed48151687ac5254ef635c1` | docs(perf): record RoadGuard round 3 verification | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 17 | `0d5dc235e253157854b8262f80d8de9c705d89d9` | perf(web): prioritize foreground reads and native video | `MIXED` | API-01 · bảo toàn đúng lệnh upload đã chốt nếu tách bộ tải | Ưu tiên đọc/ghi, native video, scheduler |
| 18 | `3dfc87c4bf82ad3d195c6b494303be7dda2a9080` | docs(perf): record RoadGuard V3 inventory and baseline checkpoint | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 19 | `bc95690cbb6727ac2134dfa56a88b3a5f5be0352` | perf(ai): read detection pages independently of video buffering | `MIXED` | FX-08 · bootstrap detections độc lập với trạng thái media | Tách tải theo tài nguyên |
| 20 | `1a2fef91ceb136a99955feafa5cb50d810bc4ea8` | perf(ai): use verified 100-row detection pages | `MIXED` | BL-04 · kiểm job, attempt và tiến triển phân trang | Cỡ trang 100 |
| 21 | `ec985951567dbfeb8f0d8d9b5351a682a7786277` | perf(ai): hydrate all scoped detections with bounded concurrency | `MIXED` | BL-04, FX-08 · chống lẫn attempt, cấp dữ liệu đúng candidate và lỗi riêng | Concurrency, chia lịch hydrate |
| 22 | `20891382a6a3d12dd821c2b471de25a2b6cedb6f` | perf(ai): overlap verified task and dataset discovery | `MIXED` | FX-08 · đối chiếu quan hệ task/dataset khi discovery hoặc handoff | Đọc song song |
| 23 | `0387f52a727dba9e48b7dd0525a2abcbe19e43bb` | docs(perf): record AI preview and telemetry availability | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 24 | `dcd6e1d2be3b2f8ba8293042f8935a246f3ce179` | perf(ai): share verified mission discovery with review entry | `MIXED` | FX-08 · guard scope của snapshot truyền từ tracker nếu áp dụng | Prefetch và chia sẻ query |
| 25 | `f43ebc891868b24e43e15011d4f9b0845152d4ac` | perf(ai): reuse scoped detection pages on review entry | `MIXED` | FX-08 · chỉ nhận trang đầu khi đúng work/attempt | Tái dùng trang, query cache |
| 26 | `4444b2077e002c8c040cd725aafa4c05f516e9ba` | docs(perf): record full AI worker probe and scoped revisit benchmark | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 27 | `efe6ffd3c96797da9a658dc18329b673a7b289c8` | perf(ai): share concurrent linked defect reads in review scope | `PERFORMANCE_ONLY` | — | Ghép GET Defect đang chạy theo scope AI |
| 28 | `4c409c3921412e6d73a5e1df9a97bd66d80b3aef` | docs(perf): record linked defect test and reporting read inventory | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 29 | `675e7d4f11e31f5a4ff5e75ba8405877d53f1786` | perf(reports): reuse scoped project summaries across dashboard and reports | `MIXED` | FX-01, BL-02 · giữ đúng scope/filters và trạng thái nguồn báo cáo | Chia sẻ summary |
| 30 | `c8299cb47d13995fa5ca1e004d07b250aaad0749` | docs(perf): record shared reporting summary measurements | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 31 | `cb86a9384f8fa0935f40d024c0b6837ef9a96cdc` | perf(dashboard): overlap supervisor overviews and reporting reads | `MIXED` | BL-02 · giữ availability và điều kiện đầy đủ của số liệu | Đọc overview và summary đồng thời |
| 32 | `a4272b00b9464e3f7bbcfacbfec228d55c91f05a` | perf(projects): read authorized detail sections in parallel | `PERFORMANCE_ONLY` | — | Đọc song song các phần đã có quyền |
| 33 | `8cee116d2169cc0a831b520e56e99a5a9cebf8f0` | docs(perf): record dashboard and project detail measurements | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 34 | `cfa93db951fff113b2bc9b0352eb2519fa974db4` | perf(alignment): reuse the scoped project catalog on navigation | `MIXED` | FX-01 · giữ lỗi và scope catalog dự án ở Tim tuyến | Tái sử dụng danh mục |
| 35 | `11fa2c5994d059527865c1b5cd5546cfa2f8bb29` | docs(perf): record alignment catalog reuse and survey read inventory | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 36 | `cdcebefdbe7e89cf3f71361457c6d50d9c30e492` | perf(prefetch): preserve pending reads during video seek | `PERFORMANCE_ONLY` | — | Scheduler giữ GET chờ trong lúc seek |
| 37 | `bc65740a23b542e0e4c629a97ec2c3eefab7b053` | perf(projects): share Fast Track membership queries | `PERFORMANCE_ONLY` | — | Tái dùng query thành viên Fast Track |
| 38 | `4d9e12ca9597c341f29977d0315749ce36333485` | perf(surveys): overlap verified geometry and operator reads | `MIXED` | FX-07 · giữ kiểm pin và Operator khi tách nguồn | Overlap geometry/membership |
| 39 | `ebb5bcda84c1ef5903d42bb67db4ab75fa213a47` | docs(perf): record V3 cache, survey and prefetch verification | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 40 | `9a1d56ae0664e05bcdef7ab00a091b9a3e5a50f1` | perf(field): overlap history and pinned submission reads | `MIXED` | FX-12 · giữ trình tự xác minh TASK/pin bản nộp | Overlap history/current submission |
| 41 | `5072c6f79449e8d5aa7939f9572705c93696b55a` | perf(intake): reuse verified Case detail for classification | `MIXED` | FX-10 · xác thực Case snapshot và lỗi enrichment độc lập | Tái dùng snapshot để bỏ GET trùng |
| 42 | `c22e5af0fc4423e099e81d50eea81d35f54b2331` | docs(perf): checkpoint V3 inbox and field verification | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 43 | `52502049ce303d25ee7eba790276034a5afffb5a` | perf(repair): overlap independent source reads | `PERFORMANCE_ONLY` | — | Overlap nguồn gốc hạng mục độc lập |
| 44 | `c18c7c6726410b0ee3a0361b8ea0959f80ece045` | docs(perf): record V3 repair source checkpoint | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 45 | `10b133da42e76a93ae2492f3acc40641d8bc80d9` | perf(prefetch): retain running reads during playback | `PERFORMANCE_ONLY` | — | Giữ GET đang chạy trong lúc playback |
| 46 | `04af85020d3b4ed9263b5c13e266326248aa2ce8` | perf(notifications): use the shared project catalog directly | `PERFORMANCE_ONLY` | — | Chia danh mục cho Thông báo |
| 47 | `ac0aaf7f521ccfa0d8b4789fe08b83e50123e825` | perf(ai): overlap verified tracker job reads | `PERFORMANCE_ONLY` | — | Overlap đọc job trong tracker, giữ đối chiếu có sẵn |
| 48 | `cbae5862bcce51c74ce869bd511726e202a64f27` | perf(upload): reuse the verified handover readback | `MIXED` | API-01 · resume/readback phiên upload đúng version và trạng thái VERIFIED | Loại GET lặp của upload |
| 49 | `5d5b7b0eecc7204eb3695ac2a2618f11fede5bcb` | perf(repair): release transferred evidence on scope exit | `FUNCTIONAL_FIX` | FX-13 · giải phóng URL theo item và scope | — |
| 50 | `58097c75dacc0cf4c745861a3aa337412cfe98c2` | perf(prefetch): drop obsolete project hover reads | `PERFORMANCE_ONLY` | — | Bỏ lượt hover đã lỗi thời trong scheduler |
| 51 | `dfb4595ac605ce570270d88788552d7b080eb004` | perf(reports): reuse verified project list across navigation | `PERFORMANCE_ONLY` | — | Tái sử dụng danh mục cho Báo cáo |
| 52 | `8b099aa671667f3ab0dda0e7a8b52d31d4a18336` | perf(acceptance): reuse scoped project members for crew names | `MIXED` | BL-08 · giữ scope project/member khi tìm tên Crew | Tái sử dụng query membership |
| 53 | `5ddc8c02fc052944b9c49f697dc48dd47c4683b4` | fix(ai): seek to the decoded frame within its rounded timestamp | `FUNCTIONAL_FIX` | FX-09 · vị trí seek trong cửa sổ timestamp, dùng source cuối sau ea95e39 | — |
| 54 | `e33c7638dc88d59df14a9db13dbea445e7aa5a5e` | perf(prefetch): preserve menu priority for shared catalog reads | `PERFORMANCE_ONLY` | — | Giữ ưu tiên menu khi chia sẻ GET danh mục |
| 55 | `1e52f5bc56020656be06ddc89afe770a470bbd0b` | perf(dashboard): share scoped package reads and verify visible repair totals | `MIXED` | BL-01 · phân biệt số gói, số item và số khiếm khuyết | Chia query với danh sách gói |
| 56 | `946141201489d2de5e0b6155e8d2bbb9d5690d03` | test(offline): measure project switches, warm navigation and reload by role | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 57 | `2873f57d22f5852eb585c90c5f38a8d674ecae96` | docs(perf): record recovered PM and Supervisor runtime measurements | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 58 | `28d11da2c48f0b73287cac49ae6b6e1f4594a6a3` | fix(ai): restart detection review when the processing attempt changes | `FUNCTIONAL_FIX` | BL-04 · restart khi attempt đổi và dọn scope cũ | — |
| 59 | `2a49d611b25a7e11a85ac4ca228b88f229eec316` | perf(gis): share verified geometry reads within the current office session | `MIXED` | FX-21 · kiểm session, pin GIS và từ chối set mơ hồ | Cache geometry dùng chung |
| 60 | `2161bb1ee07047d6d7f04d6f06587dc44353a704` | perf(profile): share the verified profile query with the account modal | `MIXED` | FX-02 · chặn profile sai actor/role, giữ refresh sau ghi | Chia sẻ query profile |
| 61 | `436a5242e956e3ec72c78698cfe97742db604227` | test(routes): verify office route matrix and authorization guards | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 62 | `c4d76978afa214aae287478c206775f6d27c9c22` | docs(perf): record PM Kenh Dong preview measurements | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 63 | `e21cd4ef9b34db1fa0983a71645d044bd2f6d8b3` | docs(perf): verify PM survey filter and reload | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 64 | `adc8fe37c19040866457f9936965e1eb35f58a58` | perf(proxy): reuse verified Ubuntu HTTPS connections | `PERFORMANCE_ONLY` | — | Reuse kết nối HTTPS proxy |
| 65 | `d01b1d9ae1d51f67e8d38745e81a9e0af1008b2e` | perf(ai): skip redundant decision reads for verified undecided REAL candidates | `MIXED` | BL-05 · điều kiện chặt nếu suy ra REAL chưa có quyết định | Giảm GET current-decision |
| 66 | `9fd9b22a891d81ac97b12504b173b705ae4c268d` | perf(dashboard): defer hidden repair package items | `MIXED` | BL-01 · bảo toàn tổng gói và báo item chưa đủ dữ liệu | Chỉ đọc item của hàng đang hiện |
| 67 | `36dce1d23afd8ca7bb266ae75fdbf33fcb3dbb71` | docs(perf): record paired dashboard and AI runtime verification | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 68 | `32c343b8d3ebcdc74895b3ac08aa943e0c2be4da` | docs(perf): retain supervisor preview timeout evidence | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 69 | `dbf15ab5a7cf42af434b5eba65b07e9325712eec` | perf(warmup): prioritize repair packages after PM dashboard | `PERFORMANCE_ONLY` | — | Ưu tiên warm-up Gói sửa chữa |
| 70 | `9edd02cb1deafe2e24615fd4860a4a2925a5bb5b` | docs(perf): record repair navigation and AI runtime follow-up | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 71 | `ea95e39b634799f852a6411f48962bfb371700a4` | fix(ai): guard presentation across detection seeks | `FUNCTIONAL_FIX` | FX-09 · bỏ callback/frame/overlay sai selection và source | — |
| 72 | `76c46fd98062a28890365c133d0741a473d1857b` | fix(dashboard): require complete supervisor repair metrics | `BUSINESS_LOGIC` | BL-02 · chỉ tổng hợp KPI có các bucket đầy đủ theo từng dự án | — |
| 73 | `89eb9bd4514ee6d93b9ea6cf1f23270e27077f55` | docs(perf): record AI seek and supervisor metric evidence | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 74 | `617a9a8ce0a4b5c83c4851827d8c20a04b7c2f46` | test(perf): diagnose AI and supervisor runtime acceptance gaps | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 75 | `7e9bb8ab94dce2458aa4bb06fb51c52dcd8df30d` | perf(geometry): keep CRS reads independent of draft selection | `MIXED` | FX-05 · lifecycle CRS độc lập với draft và lỗi CRS có retry riêng | Giảm GET CRS khi chọn draft |
| 76 | `fab63a83e540070219e0b6d418ad07fbf9d0e2aa` | perf(survey): share pinned geometry reads within survey detail | `MIXED` | FX-07 · kiểm geometry đúng route/version/set khi đọc nhóm pin | Dedupe geometry cùng pin |
| 77 | `0c54c6e378027eadc88b14b48057ac4d8fd767c6` | perf(intake): overlap independent report matching reads | `MIXED` | FX-11 · giữ kết quả/lỗi theo report khi đọc song song | Overlap nhiều Report |
| 78 | `3b34f1c4e907ae74920a59e7a4be70e457560b43` | perf(repair): reuse verified package items for execution history | `MIXED` | FX-14 · pin package version trong lịch sử thi công | Reuse collection item |
| 79 | `7976d7600dab2d1d5b45d5722232b6f8883dbaea` | perf(research): reuse office project catalog in validation overview | `PERFORMANCE_ONLY` | — | Dùng chung danh mục trong nghiên cứu/kiểm định |
| 80 | `7f1c231a683cdebcedc7d7d9924f4dc77c96006c` | perf(repair): cancel obsolete transferred obligation reads | `FUNCTIONAL_FIX` | FX-13 · hủy lượt đọc nghĩa vụ/item/ảnh đã rời scope | — |
| 81 | `17762bb4e1d6f6ce71fa88aeab376cfcd77ee9ba` | perf(prefetch): prioritize foreground consumers of project catalog | `PERFORMANCE_ONLY` | — | Nâng ưu tiên consumer danh mục |
| 82 | `eabb0baefee874059983779bc5610ce9a3e6c38b` | perf(profile): prioritize queued account reads when opening modal | `PERFORMANCE_ONLY` | — | Nâng ưu tiên lượt đọc profile |
| 83 | `3050db22843a39aa7b400e0dbda74b4ebd89cdc3` | perf(geometry): cancel obsolete alignment scope reads | `FUNCTIONAL_FIX` | FX-05 · hủy context/CRS khi rời scope | — |
| 84 | `1a5b7c7d3228f663e21b53a3379fc20a99b4a536` | perf(survey): prioritize queued flight list reads | `PERFORMANCE_ONLY` | — | Nâng ưu tiên danh sách đợt bay |
| 85 | `03375c293ee01a604a046eafc0c6e811ff4051ef` | perf(repair): overlap independent item execution history reads | `PERFORMANCE_ONLY` | — | Overlap history độc lập, giữ pin FX-14 của commit trước |
| 86 | `af3ca62d7cd4a3aef327661dc7ab37450997277f` | perf(reports): share reporting geometry across office screens | `PERFORMANCE_ONLY` | — | Chia query hình học giữa Báo cáo và KPI |
| 87 | `20a6d24ecc5695379134e0ae32879b1080e95407` | perf(survey): read project warranty deadline directly | `MIXED` | BL-03 · hợp đồng hạn PROJECT duy nhất, triển khai theo bản thay thế f48a40a5 | Bỏ GET hạn riêng của bản trung gian |
| 88 | `830cf4744c2950cef0ad4a791ac4517ef8283921` | perf(survey): cancel obsolete scope reads | `FUNCTIONAL_FIX` | FX-06 · hủy GET và phân trang cũ theo vòng đời form | — |
| 89 | `f48a40a586e5207d4099d6bff74784de4cd60f0d` | perf(survey): reuse verified work package for warranty deadline | `MIXED` | BL-03 · dùng warranty từ work-package đã xác minh | Dùng chung lượt tải work-package |
| 90 | `b80185af13a4fc6df652d5c665a8773d0e14dbe4` | perf(repair): verify transferred rows without restarting pagination | `MIXED` | BL-06 · xác minh nghĩa vụ từng trang và giữ strict cho caller khác | Tránh đọc lại trang đầu |
| 91 | `50203e44d47421026e5124f0dd1584241b6cd11a` | perf(acceptance): cancel obsolete closeout detail reads | `FUNCTIONAL_FIX` | FX-15 · hủy chi tiết nghiệm thu đúng vòng đời | — |
| 92 | `9d45e834ff8fc02bdb00ed2ca9f7f5550ff06503` | perf(fast-track): reuse verified transfer details for crew | `MIXED` | BL-07 · kiểm assignment nguồn hiện có khi dùng snapshot | Bỏ GET detail trùng của Fast Track |
| 93 | `12e2daad5b561bb132572d3717f4c2a7f80cd2b6` | perf(personnel): reuse verified history inside account detail | `MIXED` | FX-19 · guard completeness khi dùng lịch sử phân công | Bỏ GET lặp trong modal |
| 94 | `b08ee5d20a14de255ba361d8c97180b9248e9838` | perf(repair): share fresh reads after invalidation | `MIXED` | FX-14 · sau ghi bỏ response trước invalidation, giữ readback đúng | Tái dùng lượt đọc mới |
| 95 | `f83be9c54db924e9bad0e3e9c0593f76d023a3a6` | perf(acceptance): reuse complete item collection in closeout detail | `MIXED` | FX-16 · chỉ dùng collection đủ trang khi giữ snapshot | Bỏ GET item trùng |
| 96 | `8346a9a98abe1619ade588ed0aaa3c2986c1f83e` | perf(acceptance): reuse verified reads in submission history | `MIXED` | BL-08 · giữ pin submission/task/attempt và có đọc mới nếu cần | Reuse history và bản nộp hiện hành |
| 97 | `946df46414e354025afea285a92454e4a52a24dc` | docs(perf): record repair evidence and reconnect acceptance | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 98 | `af174dfe9758a513f2375e9e6c5fefbb7c111936` | perf(retention): reuse verified file details in basis form | `BUSINESS_LOGIC` | BL-09 · chốt căn cứ/file version theo lúc mở form | — |
| 99 | `d286cfd5372202b9097a3a37cf6f7032f73e7209` | docs(perf): record retention and Case media runtime evidence | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 100 | `bb827e29d8b1f0ecd5be772af2dbf0e1b48b06ba` | perf(exports): cancel obsolete verified downloads | `FUNCTIONAL_FIX` | FX-18 · hủy export báo cáo/training theo phiên và project | — |
| 101 | `39d5a4fa12e1e7994ca0874986c5f1204f3c489f` | docs(perf): record export and Fast Track runtime evidence | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 102 | `953eca88ccaba9868a9f36781df9661c0319174c` | perf(reports): cancel obsolete risk export downloads | `FUNCTIONAL_FIX` | FX-18 · áp dụng vòng đời hủy cho risk export | — |
| 103 | `f2c87c3e510db3e7277fe55718bae14aaec0896a` | docs(perf): record risk export and GIS acceptance evidence | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |
| 104 | `8cf8e1018c3d7470226d6a44cd753a00c344c01c` | perf(geometry): abort obsolete confirmed geometry reads | `FUNCTIONAL_FIX` | FX-05 · chặn request/response geometry xác nhận đã lỗi thời | — |
| 105 | `b40dfb93a1d2adf7ffe2c1f2eb0609990f39e8a6` | docs(perf): record confirmed geometry cancellation acceptance | `TEST_OR_DOCUMENTATION_ONLY` | — | Regression, runner hoặc bằng chứng. Tham chiếu ở mục liên quan. |

## Đối chiếu 110 tệp source trong diff cuối

Cột blob so sánh đúng đường dẫn tại hai SHA Hoàng và SHA Khoa. Blob khác cần đọc chức năng tương ứng. Dấu gạch ở cột cuối dùng cho tệp hiệu năng hoặc tệp hỗ trợ chưa có mục chức năng riêng. Các mã mục khác là chỉ dẫn rà, còn phạm vi cụ thể của từng file/function nằm trong mục chi tiết và bảng commit. Lệnh Git để kiểm lại theo mã ngắn là `git show <sha> -- '<path>'`. Đối với Khoa, đọc ở `010230d`.

| Tệp | Trạng thái Hoàng | Blob ở Khoa | Commit chạm tệp | Mục liên quan |
| --- | --- | --- | --- | --- |
| `src/App.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `023662d8` | — |
| `src/api/client.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `ba68b30f`, `0d5dc235` | — |
| `src/api/officeWarmup.ts` | Thêm ở HEAD Hoàng | Vắng path ở Khoa | `ba68b30f`, `f4ec62d9`, `9fff0303`, `0d5dc235`, `cdcebefd`, `10b133da`, `58097c75`, `dbf15ab5`, `17762bb4` | — |
| `src/api/queryClient.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `9496d74d` | — |
| `src/api/services/acceptanceService.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ae34b308`, `8b099aa6`, `50203e44`, `f83be9c5`, `8346a9a9` | FX-14, FX-16, BL-08, FX-15 |
| `src/api/services/aiRunDetailService.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `ac0aaf7f` | — |
| `src/api/services/alignmentService.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `3050db22`, `f48a40a5` | FX-05, BL-03 |
| `src/api/services/caseInboxQueries.ts` | Thêm ở HEAD Hoàng | Vắng path ở Khoa | `9fff0303` | FX-04, FX-11 |
| `src/api/services/coverageDocumentService.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `0d5dc235` | API-01 |
| `src/api/services/dashboardService.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `f4ec62d9`, `3acd6051`, `9fff0303`, `1e52f5bc` | FX-01, FX-03, FX-04, FX-11, FX-17, FX-22, BL-01 |
| `src/api/services/defectGeoService.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `2a49d611` | FX-21 |
| `src/api/services/fastTrackService.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `9d45e834` | FX-01, FX-03, FX-04, FX-11, FX-17, BL-07 |
| `src/api/services/fieldTaskReadService.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `9a1d56ae` | FX-12 |
| `src/api/services/handoverUploadService.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `0d5dc235`, `cbae5862` | API-01 |
| `src/api/services/personnelDetailRead.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `12e2daad` | FX-19 |
| `src/api/services/personnelScreen.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/api/services/profileService.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `ba68b30f`, `2161bb1e` | FX-01, FX-03, FX-04, FX-11, FX-17, FX-02 |
| `src/api/services/projectCatalog.ts` | Thêm ở HEAD Hoàng | Vắng path ở Khoa | `9496d74d`, `cfa93db9`, `e33c7638`, `17762bb4` | FX-01 |
| `src/api/services/projectExportService.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `bb827e29` | FX-18 |
| `src/api/services/projectQueries.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `9496d74d`, `ba68b30f`, `bc65740a`, `dfb4595a` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/api/services/projectServerFacts.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `20a6d24e`, `f48a40a5` | BL-03 |
| `src/api/services/projectService.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `9496d74d`, `85bf060d` | FX-01 |
| `src/api/services/projectSummaryQuery.ts` | Thêm ở HEAD Hoàng | Vắng path ở Khoa | `675e7d4f` | FX-01, BL-02 |
| `src/api/services/proposalReadModel.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ae34b308`, `85bf060d`, `1e52f5bc`, `9fd9b22a`, `3b34f1c4` | FX-14, FX-16, BL-01 |
| `src/api/services/repairQueryInvalidation.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `3acd6051`, `b08ee5d2` | BL-01, FX-04, FX-22, FX-14 |
| `src/api/services/repairWorkflowService.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `b80185af` | BL-06 |
| `src/api/services/reportMatchingService.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `0c54c6e3` | FX-11 |
| `src/api/services/reportingMenuService.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/api/services/researchSourceService.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/api/services/retentionService.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/api/services/segmentSetService.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `830cf474` | FX-06 |
| `src/api/services/sourceVideoService.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `d9db74d1` | FX-20 |
| `src/api/services/supDashboardService.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `9496d74d`, `675e7d4f`, `cb86a938` | FX-01, BL-02 |
| `src/api/services/surveyPlanningService.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `9496d74d`, `f4ec62d9`, `3acd6051`, `4d9e12ca`, `fab63a83`, `1a5b7c7d`, `830cf474`, `f48a40a5` | FX-01, FX-22, BL-01, FX-04, FX-07, FX-06, BL-03 |
| `src/api/services/surveyService.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `9fff0303`, `85bf060d`, `1a2fef91`, `20891382`, `efe6ffd3`, `28d11da2`, `d01b1d9a` | FX-01, FX-03, FX-04, FX-11, FX-17, BL-04, FX-08, BL-05 |
| `src/api/services/triageService.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `5072c6f7` | FX-01, FX-03, FX-04, FX-11, FX-17, FX-10 |
| `src/api/services/validationService.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `7976d760` | — |
| `src/api/services/workflowCollection.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `b80185af` | BL-06 |
| `src/components/common/UserProfileModal.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `2161bb1e`, `eabb0bae` | FX-02 |
| `src/components/layout/Header.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `023662d8` | — |
| `src/components/layout/OfficeLayout.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `9fff0303` | — |
| `src/hooks/useNotificationInbox.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/hooks/useWarrantyWindow.ts` | Xóa ở HEAD Hoàng | Trùng baseline Hoàng | `20a6d24e`, `f48a40a5` | BL-03 |
| `src/index.css` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `023662d8` | — |
| `src/main.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `9496d74d` | — |
| `src/pages/(pm)/AIReviewInbox.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(pm)/CreateSurvey.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `f4ec62d9`, `830cf474` | FX-22, FX-06 |
| `src/pages/(pm)/DefectDetailVerify.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `023662d8` | — |
| `src/pages/(pm)/DroneMissionAIReview.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `023662d8`, `dcd6e1d2` | FX-08 |
| `src/pages/(pm)/FastTrackDispatch.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(pm)/FieldTasks.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(pm)/NotificationsHandoffHub.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `04af8502` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(pm)/OfflineCoordination.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(pm)/PMDashboard.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `3acd6051`, `9fff0303`, `1e52f5bc`, `9fd9b22a` | FX-01, FX-03, FX-04, FX-11, FX-17, BL-01, FX-22 |
| `src/pages/(pm)/ProfilePage.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `8f24fb4c`, `2161bb1e` | FX-01, FX-03, FX-04, FX-11, FX-17, FX-02 |
| `src/pages/(pm)/ProjectList.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `9496d74d`, `ba68b30f`, `dfb4595a` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(pm)/ProjectOverview.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `8f24fb4c`, `a4272b00` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(pm)/RepairProposals.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ae34b308` | FX-14, FX-16 |
| `src/pages/(pm)/SurveyRequests.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `f4ec62d9` | FX-01, FX-03, FX-04, FX-11, FX-17, FX-22 |
| `src/pages/(pm)/ai-review/CaseClassification.tsx` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `5072c6f7` | FX-10 |
| `src/pages/(pm)/ai-review/DrawerDecisionForm.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `5072c6f7` | FX-10 |
| `src/pages/(pm)/ai-review/ReportMatchingPanel.tsx` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `0c54c6e3` | FX-11 |
| `src/pages/(pm)/ai-review/ReportRoutingPanel.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `023662d8` | — |
| `src/pages/(pm)/ai-review/useCaseIntake.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `9fff0303` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(pm)/alignment/useGeometryReadModel.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `cfa93db9`, `7e9bb8ab`, `3050db22`, `8cf8e101` | FX-01, FX-05 |
| `src/pages/(pm)/create-survey/CreateSurveyForm.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `f48a40a5` | BL-03 |
| `src/pages/(pm)/create-survey/types.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `f48a40a5` | BL-03 |
| `src/pages/(pm)/dashboard/OperationalClocksWidget.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `3acd6051` | BL-01, FX-04, FX-22 |
| `src/pages/(pm)/drone-review/MissionScrubber.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `59fcca63` | — |
| `src/pages/(pm)/drone-review/MissionViewport.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `5ddc8c02`, `ea95e39b` | FX-09 |
| `src/pages/(pm)/drone-review/aiReviewMissionQuery.ts` | Thêm ở HEAD Hoàng | Vắng path ở Khoa | `dcd6e1d2`, `f43ebc89` | FX-08 |
| `src/pages/(pm)/drone-review/progressiveDetectionReview.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `bc95690c`, `1a2fef91`, `ec985951`, `f43ebc89`, `28d11da2` | FX-08, BL-04 |
| `src/pages/(pm)/drone-review/useDroneMissionReview.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `023662d8`, `f43ebc89`, `28d11da2` | FX-08, BL-04 |
| `src/pages/(pm)/fast-track/useFastTrackDispatch.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(pm)/fast-track/useFastTrackPeople.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `bc65740a` | — |
| `src/pages/(pm)/fast-track/useFastTrackPolicy.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(pm)/projects/ProjectGridView.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(pm)/projects/ProjectTableView.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(pm)/repair-proposals/PackageExecutionTimes.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `3b34f1c4`, `03375c29` | FX-14 |
| `src/pages/(pm)/repair-proposals/ProposalSourcePanel.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `52502049` | — |
| `src/pages/(pm)/repair-proposals/ProposalTableRow.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `3b34f1c4` | FX-14 |
| `src/pages/(pm)/repair-proposals/ResponsibilityItemPanel.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `5d5b7b0e`, `7f1c231a` | FX-13 |
| `src/pages/(pm)/repair-proposals/useRepairProposalsState.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ae34b308`, `8f24fb4c`, `1e52f5bc`, `9fd9b22a` | FX-14, FX-16, BL-01 |
| `src/pages/(pm)/surveys/AiRunTracker.tsx` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `dcd6e1d2`, `f43ebc89` | FX-08 |
| `src/pages/(pm)/surveys/SourceVideoPanel.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `d9db74d1` | FX-20 |
| `src/pages/(sup)/AcceptanceList.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ae34b308` | FX-14, FX-16 |
| `src/pages/(sup)/AuditTrail.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(sup)/DroneRegistry.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(sup)/EvidenceCloseoutDetail.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ae34b308`, `50203e44`, `f83be9c5`, `8346a9a9` | FX-14, FX-16, FX-15, BL-08 |
| `src/pages/(sup)/PersonnelManagement.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(sup)/ResearchValidation.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `7976d760` | — |
| `src/pages/(sup)/SupDashboard.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `76c46fd9` | FX-01, FX-03, FX-04, FX-11, FX-17, BL-02 |
| `src/pages/(sup)/SystemControl.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(sup)/audit-trail/ProjectAuditTrail.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(sup)/dashboard/useSupDashboardState.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `675e7d4f` | FX-01, BL-02 |
| `src/pages/(sup)/evidence-closeout/SubmissionHistoryPanel.tsx` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `8346a9a9` | BL-08 |
| `src/pages/(sup)/research/ResearchWorkspace.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(sup)/research/TrainingExportPanel.tsx` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `bb827e29` | FX-18 |
| `src/pages/(sup)/risk-analytics/DossierMenuPanel.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `bb827e29` | FX-18 |
| `src/pages/(sup)/risk-analytics/ReportingMenu.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `8f24fb4c`, `023662d8`, `675e7d4f`, `af3ca62d` | FX-01, FX-03, FX-04, FX-11, FX-17, BL-02 |
| `src/pages/(sup)/risk-analytics/ReportingMetricsPanel.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `675e7d4f`, `af3ca62d` | FX-01, BL-02 |
| `src/pages/(sup)/risk-analytics/reportOverviewMetrics.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `76c46fd9` | BL-02 |
| `src/pages/(sup)/risk-analytics/useRiskAnalyticsState.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `dfb4595a`, `953eca88` | FX-18 |
| `src/pages/(sup)/system-control/ProjectRetentionDetailModal.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `af174dfe` | BL-09 |
| `src/pages/(sup)/system-control/RetentionBasisForm.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `af174dfe` | BL-09 |
| `src/pages/(sup)/system-control/UserDetailModal.tsx` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `12e2daad` | FX-19 |
| `src/pages/(sup)/system-control/useLegalHoldState.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f` | FX-01, FX-03, FX-04, FX-11, FX-17 |
| `src/pages/(sup)/system-control/usePersonnelState.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `ba68b30f`, `12e2daad` | FX-01, FX-03, FX-04, FX-11, FX-17, FX-19 |
| `src/types/domain.ts` | Sửa ở HEAD Hoàng | Blob khác, xem theo mục | `3b34f1c4` | FX-14 |
| `src/utils/maplibre.ts` | Sửa ở HEAD Hoàng | Trùng baseline Hoàng | `023662d8` | — |
