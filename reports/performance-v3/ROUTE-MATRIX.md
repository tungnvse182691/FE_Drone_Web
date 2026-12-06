# Route Matrix

R09/R33 tại `dbf15ab` có thêm ba lượt runtime hợp lệ, đầy đủ Dashboard và bảng 8 gói. T2 4673–5065 ms và đích 1898–1997 ms ở hai lượt ứng viên. [Benchmark](BENCHMARK.md)

R09 `/pm/dashboard` có hai cặp A/B hợp lệ trên `9fd9b22`, đủ KPI, 3 dòng đầu và mở rộng 8 dòng. `TARGET_NOT_MET` về thời gian T2. R33 `/pm/proposals` đọc đủ bảng đích và phạm vi nghĩa vụ ở cả bốn lượt, mốc click → đủ dữ liệu 1.374–2.435 ms. Còn các ca F5, quay lại, retry và phạm vi dự án. [Benchmark](BENCHMARK.md)

Đã đo một mốc dữ liệu qua giao diện ở R61 (KPI nghiệm thu Sup) và R64 (nhân sự trong chi tiết dự án Sup). Nghiệm thu toàn route và ca tương ứng của PM còn mở. Xem [Benchmark](BENCHMARK.md).

Đã đối chiếu lại 111 entry có path hoặc index tại `04af85020d3b4ed9263b5c13e266326248aa2ce8` trên `feature/roadguard-ui-performance`. Cột dòng trỏ đến khai báo route tại SHA này. `AUDITED` ghi nhận việc đối chiếu cấu hình route. [App.tsx](../../src/App.tsx)

| ID | Vai trò | Route | Đích | Dòng | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| R01 | Public | `/login` | Login | 87 | AUDITED |
| R02 | Public | `/accept-invitation` | loadAcceptInvitation | 88 | AUDITED |
| R03 | Public | `/invite/:token` | loadAcceptInvitation | 89 | AUDITED |
| R04 | Public | `/auth/setup-password` | loadAcceptInvitation | 90 | AUDITED |
| R05 | Public | `/setup-password` | loadAcceptInvitation | 91 | AUDITED |
| R06 | PM/Sup | `/force-change-password` | loadForceChangePassword | 96 | AUDITED |
| R07 | PM | `/pm` | PMLayout | 101 | AUDITED |
| R08 | PM | `/pm` | Navigate → /pm/dashboard | 102 | AUDITED |
| R09 | PM | `/pm/dashboard` | PMDashboard | 103 | TARGET_NOT_MET · 3/8 gói, KPI đã đối chiếu |
| R10 | PM | `/pm/projects` | ProjectList | 104 | AUDITED |
| R11 | PM | `/pm/projects/:id` | ProjectOverview | 105 | AUDITED |
| R12 | PM | `/pm/projects/:id/alignment` | AlignmentSegments | 106 | AUDITED |
| R13 | PM | `/pm/alignment` | AlignmentSegments | 107 | AUDITED |
| R14 | PM | `/pm/surveys` | SurveyRequests | 108 | PARTIAL · một lượt lỗi, một lượt đọc được 21 hồ sơ |
| R15 | PM | `/pm/surveys/create` | CreateSurvey | 109 | AUDITED |
| R16 | PM | `/pm/surveys/:id` | DroneMissionAIReview | 110 | AUDITED |
| R17 | PM | `/pm/surveys/:id/review` | DroneMissionAIReview | 111 | AUDITED |
| R18 | PM | `/pm/drone-mission` | DroneMissionAIReview | 112 | AUDITED |
| R19 | PM | `/pm/drone-mission/:id` | DroneMissionAIReview | 113 | TARGET_NOT_MET · 252 ID/chi tiết sau retry |
| R20 | PM | `/pm/ai-inbox` | AIReviewInbox | 114 | AUDITED |
| R21 | PM | `/pm/defects/:id/verify` | DefectDetailVerify | 115 | AUDITED |
| R22 | PM | `/pm/defects/:id/verify-a` | DefectDetailVerify | 116 | AUDITED |
| R23 | PM | `/pm/defects/:id/verify-b` | DefectDetailVerify | 117 | AUDITED |
| R24 | PM | `/pm/repair-batches/create` | Navigate → /pm/proposals | 118 | AUDITED |
| R25 | PM | `/pm/repair-batches/:id/submit` | Navigate → /pm/proposals | 119 | AUDITED |
| R26 | PM | `/pm/repair-batches/assign` | AssignCrew | 120 | AUDITED |
| R27 | PM | `/pm/field-tasks` | FieldTasks | 121 | AUDITED |
| R28 | PM | `/pm/offline` | OfflineCoordination | 122 | AUDITED |
| R29 | PM | `/pm/conflicts` | Navigate → /pm/offline | 123 | AUDITED |
| R30 | PM | `/pm/conflict-center` | OfflineCoordination | 124 | AUDITED |
| R31 | PM | `/pm/fast-track` | FastTrackDispatch | 125 | AUDITED |
| R32 | PM | `/pm/dispatch` | FastTrackDispatch | 126 | AUDITED |
| R33 | PM | `/pm/proposals` | RepairProposals | 127 | PARTIAL · 4 lượt từ Dashboard đủ bảng và phạm vi |
| R34 | PM | `/pm/proposals/:id` | ProposalApprovalDetail | 128 | AUDITED |
| R35 | PM | `/pm/work-packages` | RepairProposals | 129 | AUDITED |
| R36 | PM | `/pm/work-packages/:id` | ProposalApprovalDetail | 130 | AUDITED |
| R37 | PM | `/pm/repair-batches` | RepairProposals | 131 | AUDITED |
| R38 | PM | `/pm/repair-batches/:id` | ProposalApprovalDetail | 132 | AUDITED |
| R39 | PM | `/pm/work-orders/confirm` | EvidenceCloseoutDetail | 133 | AUDITED |
| R40 | PM | `/pm/work-orders/:id/confirm` | EvidenceCloseoutDetail | 134 | AUDITED |
| R41 | PM | `/pm/evidence-closeout` | EvidenceCloseoutDetail | 135 | AUDITED |
| R42 | PM | `/pm/evidence-closeout/:id` | EvidenceCloseoutDetail | 136 | AUDITED |
| R43 | PM | `/pm/acceptance` | AcceptanceList | 137 | AUDITED |
| R44 | PM | `/pm/acceptance/:batchId` | EvidenceCloseoutDetail | 138 | AUDITED |
| R45 | PM | `/pm/research-validation` | ResearchWorkspace | 139 | AUDITED |
| R46 | PM | `/pm/rpt-09` | ResearchValidation | 140 | AUDITED |
| R47 | PM | `/pm/audit-trail` | AuditTrail | 141 | PARTIAL · 28 sự kiện, chi tiết, quay lại và F5 |
| R48 | PM | `/pm/rpt-10` | AuditTrail | 142 | AUDITED |
| R49 | PM | `/pm/reports` | ReportingMenu | 143 | AUDITED |
| R50 | PM | `/pm/risk-analytics` | RiskAnalytics | 144 | AUDITED |
| R51 | PM | `/pm/retention` | SystemControl | 145 | AUDITED |
| R52 | PM | `/pm/system-control` | SystemControl | 146 | AUDITED |
| R53 | PM | `/pm/wf-12` | SystemControl | 147 | AUDITED |
| R54 | PM | `/pm/legal-hold` | SystemControl | 148 | AUDITED |
| R55 | PM | `/pm/personnel` | PersonnelManagement | 149 | AUDITED |
| R56 | PM | `/pm/team` | PersonnelManagement | 150 | AUDITED |
| R57 | PM | `/pm/profile` | ProfilePage | 151 | AUDITED |
| R58 | PM | `/pm/notifications` | NotificationsHandoffHub | 152 | AUDITED |
| R59 | Sup | `/sup` | SupLayout | 158 | AUDITED |
| R60 | Sup | `/sup` | Navigate → /sup/dashboard | 159 | AUDITED |
| R61 | Sup | `/sup/dashboard` | SupDashboard | 160 | AUDITED |
| R62 | Sup | `/sup/drones` | DroneRegistry | 161 | AUDITED |
| R63 | Sup | `/sup/projects` | ProjectList | 162 | AUDITED |
| R64 | Sup | `/sup/projects/:id` | ProjectOverview | 163 | AUDITED |
| R65 | Sup | `/sup/projects/:id/alignment` | AlignmentSegments | 164 | AUDITED |
| R66 | Sup | `/sup/alignment` | AlignmentSegments | 165 | AUDITED |
| R67 | Sup | `/sup/surveys` | SurveyRequests | 166 | AUDITED |
| R68 | Sup | `/sup/surveys/:id` | DroneMissionAIReview | 167 | AUDITED |
| R69 | Sup | `/sup/surveys/:id/review` | DroneMissionAIReview | 168 | AUDITED |
| R70 | Sup | `/sup/drone-mission` | DroneMissionAIReview | 169 | AUDITED |
| R71 | Sup | `/sup/drone-mission/:id` | DroneMissionAIReview | 170 | AUDITED |
| R72 | Sup | `/sup/cases` | AIReviewInbox | 171 | AUDITED |
| R73 | Sup | `/sup/ai-inbox` | AIReviewInbox | 172 | AUDITED |
| R74 | Sup | `/sup/fast-track` | FastTrackDispatch | 173 | AUDITED |
| R75 | Sup | `/sup/dispatch` | FastTrackDispatch | 174 | AUDITED |
| R76 | Sup | `/sup/field-tasks` | FieldTasks | 175 | AUDITED |
| R77 | Sup | `/sup/offline` | OfflineCoordination | 176 | AUDITED |
| R78 | Sup | `/sup/conflicts` | Navigate → /sup/offline | 177 | AUDITED |
| R79 | Sup | `/sup/conflict-center` | OfflineCoordination | 178 | AUDITED |
| R80 | Sup | `/sup/proposals` | RepairProposals | 179 | AUDITED |
| R81 | Sup | `/sup/proposals/:id` | ProposalApprovalDetail | 180 | AUDITED |
| R82 | Sup | `/sup/work-packages` | RepairProposals | 181 | AUDITED |
| R83 | Sup | `/sup/work-packages/:id` | ProposalApprovalDetail | 182 | AUDITED |
| R84 | Sup | `/sup/repair-batches` | RepairProposals | 183 | AUDITED |
| R85 | Sup | `/sup/approvals` | Navigate → /sup/proposals | 184 | AUDITED |
| R86 | Sup | `/sup/approvals/:id` | ProposalApprovalDetail | 185 | AUDITED |
| R87 | Sup | `/sup/approvals/:id/reject` | Navigate → /sup/proposals | 186 | AUDITED |
| R88 | Sup | `/sup/acceptance` | AcceptanceList | 187 | AUDITED |
| R89 | Sup | `/sup/acceptance/:batchId` | EvidenceCloseoutDetail | 188 | AUDITED |
| R90 | Sup | `/sup/field-acceptance` | Navigate → /sup/acceptance | 189 | AUDITED |
| R91 | Sup | `/sup/research-validation` | ResearchWorkspace | 190 | AUDITED |
| R92 | Sup | `/sup/rpt-09` | ResearchValidation | 191 | AUDITED |
| R93 | Sup | `/sup/audit-trail` | AuditTrail | 192 | AUDITED |
| R94 | Sup | `/sup/rpt-10` | AuditTrail | 193 | AUDITED |
| R95 | Sup | `/sup/evidence-closeout` | EvidenceCloseoutDetail | 194 | AUDITED |
| R96 | Sup | `/sup/evidence-closeout/:id` | EvidenceCloseoutDetail | 195 | AUDITED |
| R97 | Sup | `/sup/reports` | RiskAnalytics | 196 | AUDITED |
| R98 | Sup | `/sup/risk-analytics` | ReportingMenu | 197 | AUDITED |
| R99 | Sup | `/sup/system-control` | SystemControl | 198 | AUDITED |
| R100 | Sup | `/sup/admin` | SystemControl | 199 | AUDITED |
| R101 | Sup | `/sup/retention` | SystemControl | 200 | AUDITED |
| R102 | Sup | `/sup/wf-12` | SystemControl | 201 | AUDITED |
| R103 | Sup | `/sup/legal-hold` | SystemControl | 202 | AUDITED |
| R104 | Sup | `/sup/personnel` | PersonnelManagement | 203 | AUDITED |
| R105 | Sup | `/sup/team` | PersonnelManagement | 204 | AUDITED |
| R106 | Sup | `/sup/profile` | ProfilePage | 205 | AUDITED |
| R107 | Sup | `/sup/signoff` | Navigate → /sup/acceptance | 206 | AUDITED |
| R108 | Sup | `/sup/notifications` | NotificationsHandoffHub | 207 | AUDITED |
| R109 | PM/Sup | `/` | OfficeRedirect | 212 | AUDITED |
| R110 | PM/Sup | `/notifications` | OfficeRedirect | 215 | AUDITED |
| R111 | Public | `*` | Navigate → / | 218 | AUDITED |

## Màn hình con đã đối chiếu

- `/sup/dashboard` → `/sup/risk-analytics` (Báo cáo KPI) → “Tải lại tổng hợp”. Xác minh chỉ số chính và readback GET trên năm lượt mỗi bản. Còn mở runtime `/sup/reports` (RiskAnalytics), alias PM, tab, filter và export.

- DroneMissionAIReview dùng `run`, `work`, `job`, `dataset` và `det`. Kiểm theo ca danh sách, deep link, chọn candidate, phát/tua, overlay, GPS, bản đồ và quyết định theo vai trò.
- SurveyDatasetPanel → AiRunTracker → “Mở kết quả thẩm định” chuẩn bị query khi hover/focus. Có test chia sẻ query khi vào route review và bỏ phản hồi sau khi đổi phiên. Cần đo thao tác PM trên dữ liệu được cấp quyền.

- AI review → Dashboard → browser Back đo đủ 156 ID Sup. `f43ebc8` dùng lại hai trang cache, vẫn GET work để xác minh attempt. Deep link PM với fixture 252, F5, chuyển nhanh giữa các detection và mở drawer vẫn cần ca runtime tương ứng.
R67 có phép đo chi tiết TASK Sup đến khi phần hình học của bản ghi hiển thị. R14 dùng chung mã và còn chờ nghiệm thu PM. R31/R74 dùng query thành viên theo scope thực tế. Xem [Benchmark](BENCHMARK.md).

- Hộp thư Sup → drawer phản ánh → Phân loại kỹ thuật đã đo trên một Case có phản ánh và chưa liên kết Defect. Mở hồ sơ có Defect liên kết, ảnh và ca PM còn chờ nghiệm thu.
- Nhiệm vụ đo hiện trường → chi tiết → lịch sử và bản nộp hiện hành đã đo chuỗi GET trên fixture Sup. Các mốc sẵn sàng của modal, ảnh và luồng PM còn mở. Xem [Benchmark](BENCHMARK.md).
- Khối nguồn khiếm khuyết trong modal tạo gói Normal và chi tiết Fast Track dùng chung hai reader độc lập. Mốc modal còn chờ fixture đủ quyền. Xem [Blockers](BLOCKERS.md).

## P00 · Ca kiểm tra bên trong từng route

Mỗi mã R ở cột đầu giữ nguyên URL và vai trò trong bảng đăng ký. Các mã trên cùng dòng dùng chung mô tả thao tác. Khi chạy, ghi kết quả riêng theo **mã R × ca × vai trò × fixture**, kể cả alias dùng lại component. Mỗi ca cần ghi rõ mở từ menu hay deep link, lần đầu hay quay lại, F5, lỗi/rỗng và quyền tương ứng. Với redirect, kiểm đích, hành vi Back và GET theo scope. [Benchmark](BENCHMARK.md) · [API read matrix](API-READ-MATRIX.md)

**Mở** nghĩa là đã tìm được mã nguồn cho ca kiểm tra, còn thiếu bằng chứng runtime V3 cho các thao tác trong dòng. Với dòng có mốc đã đo, trạng thái ghi đúng vai trò, đối tượng và phần dữ liệu đã quan sát. Các alias hoặc thao tác còn lại trong cùng dòng vẫn mở. PM trả danh sách dự án rỗng ở lần probe hiện có. Dùng fixture PM có quyền để nghiệm thu các luồng cần bản ghi. [Blockers](BLOCKERS.md)

| Route | Ca | Task | Thao tác và điều kiện cần kiểm | Bằng chứng runtime V3 | Nguồn |
| --- | --- | --- | --- | --- | --- |
| R01 | 01 | P03 | Đăng nhập, hiện/ẩn mật khẩu, lỗi xác thực, phiên buộc đổi mật khẩu và chuyển Dashboard đúng vai trò. | Mở | [Login](../../src/pages/%28auth%29/Login.tsx) · [LoginForm](../../src/pages/%28auth%29/login/LoginForm.tsx) · [ProtectedRoute](../../src/components/layout/ProtectedRoute.tsx) |
| R02, R03, R04, R05 | 02 | P03 | Đọc token từ query hoặc path. Xem trước lời mời, điền tên, mật khẩu, xác nhận, đồng ý điều khoản, gửi hoặc quay về đăng nhập. Kiểm token thiếu/hết hạn trên từng alias. | Mở | [AcceptInvitation](../../src/pages/%28auth%29/AcceptInvitation.tsx) · [AcceptForm](../../src/pages/%28auth%29/accept-invitation/AcceptForm.tsx) · [ExpiredInvitationView](../../src/pages/%28auth%29/accept-invitation/ExpiredInvitationView.tsx) |
| R06 | 03 | P03 | Guard bắt buộc đổi mật khẩu. Nhập mật khẩu tạm, mật khẩu mới và xác nhận, thử lại sau lỗi, chuyển đúng Dashboard sau khi thành công. | Mở | [ForceChangePassword](../../src/pages/%28auth%29/ForceChangePassword.tsx) · [ProtectedRoute](../../src/components/layout/ProtectedRoute.tsx) |
| R07, R08, R59, R60, R109, R110, R111 | 04 | P03/P09 | Index chuyển tới Dashboard tương ứng. `/` và `/notifications` chọn đích theo phiên/vai trò, wildcard đi qua `/`. Kiểm URL cuối, lịch sử replace và request trước khi xác minh quyền. | Mở | [App](../../src/App.tsx) · [ProtectedRoute](../../src/components/layout/ProtectedRoute.tsx) |
| R07, R59 | 05 | P03/P08 | Sidebar thu gọn, menu nhóm, chuyển vai trò, logout. Chuông → popup lọc/đọc → hộp thư. Avatar → modal thông tin và bảo mật, lưu tên/đổi mật khẩu/đọc lại sau lỗi. | Mở | [OfficeLayout](../../src/components/layout/OfficeLayout.tsx) · [Header](../../src/components/layout/Header.tsx) · [NotificationBell](../../src/components/layout/NotificationBell.tsx) · [UserProfileModal](../../src/components/common/UserProfileModal.tsx) |
| R09 | 06 | P03 | Mở rộng hộp thư hoặc gói đang xử lý, chỉ số và đồng hồ nghiệp vụ. Điều hướng tạo khảo sát, danh sách, hộp thư, gói cụ thể qua `repairPackageId`. | Mở | [PMDashboard](../../src/pages/%28pm%29/PMDashboard.tsx) · [OperationalClocksWidget](../../src/pages/%28pm%29/dashboard/OperationalClocksWidget.tsx) |
| R61 | 07 | P03 | Lọc dự án, đặt lại, đọc KPI, hoạt động gần đây, PCI và đi đến nhật ký/báo cáo. | Một phần · KPI nghiệm thu sau login (P03-B) | [SupDashboard](../../src/pages/%28sup%29/SupDashboard.tsx) · [DashboardHeader](../../src/pages/%28sup%29/dashboard/DashboardHeader.tsx) · [DashboardRightCards](../../src/pages/%28sup%29/dashboard/DashboardRightCards.tsx) |
| R10, R63 | 08 | P04 | Tra cứu, lọc trạng thái, lưới/bảng, đọc KPI và mở chi tiết/tim tuyến của đúng dự án. | Mở | [ProjectList](../../src/pages/%28pm%29/ProjectList.tsx) · [ProjectListFilters](../../src/pages/%28pm%29/projects/ProjectListFilters.tsx) · [ProjectGridView](../../src/pages/%28pm%29/projects/ProjectGridView.tsx) · [ProjectTableView](../../src/pages/%28pm%29/projects/ProjectTableView.tsx) |
| R63 | 09 | P04 | Sup mở tạo/sửa/đóng dự án, chọn PM, hồ sơ bàn giao và file khi tạo. Kiểm lý do, lỗi và đọc lại sau thao tác. R10 kiểm giới hạn quyền PM. | Mở | [CreateProjectModal](../../src/pages/%28pm%29/projects/CreateProjectModal.tsx) · [EditProjectModal](../../src/pages/%28pm%29/projects/EditProjectModal.tsx) · [CloseProjectModal](../../src/pages/%28pm%29/projects/CloseProjectModal.tsx) · [ProjectList](../../src/pages/%28pm%29/ProjectList.tsx) |
| R11, R64 | 10 | P04 | Mở deep link theo ID, đọc timeline và nhân sự hiện tại/lịch sử, chọn thành viên theo vai trò, lọc tên và kiểm quyền thêm. | Một phần · R64 dữ liệu thành viên hiện tại (P04-A) | [ProjectOverview](../../src/pages/%28pm%29/ProjectOverview.tsx) · [ProjectPersonnelCard](../../src/pages/%28pm%29/project-overview/ProjectPersonnelCard.tsx) · [AddProjectMemberModal](../../src/pages/%28pm%29/project-overview/AddProjectMemberModal.tsx) |
| R11, R64 | 11 | P04 | Mở tài liệu bàn giao/PDF, xem và cập nhật hồ sơ bảo hành/độ phủ theo quyền, mở Fast Track. Đọc khai báo hoàn thành, lịch sử vận hành. Sup có form địa bàn, gia hạn sau đóng và đóng dự án. | Mở | [ProjectWarrantyCard](../../src/pages/%28pm%29/project-overview/ProjectWarrantyCard.tsx) · [ProjectConstructionCard](../../src/pages/%28pm%29/project-overview/ProjectConstructionCard.tsx) · [ProjectRenewScopeCard](../../src/pages/%28pm%29/project-overview/ProjectRenewScopeCard.tsx) · [ProjectOverview](../../src/pages/%28pm%29/ProjectOverview.tsx) |
| R12, R13, R65, R66 | 12 | P04 | Vào bằng dự án hoặc route không ID. R66 mở danh sách hồ sơ xét duyệt khi thiếu ID. Chọn dự án/tuyến, bản nháp/phiên bản, bộ phân đoạn và cấu hình. Xem MapLibre, chọn đối tượng, đổi scope và tải lại. | Một phần · R65 GET work-package (P04-B), còn render map | [AlignmentSegments](../../src/pages/%28pm%29/AlignmentSegments.tsx) · [AlignmentApprovalList](../../src/pages/%28pm%29/alignment/AlignmentApprovalList.tsx) · [useGeometryReadModel](../../src/pages/%28pm%29/alignment/useGeometryReadModel.ts) |
| R12, R13, R65, R66 | 13 | P04 | Sidebar phân đoạn, bề rộng và tấm/khe. Form nhập tim tuyến, thêm nhánh, thêm/sửa/tách phân đoạn, lý do lưu nháp, trình lại. Kiểm hành động PM, đọc/xác nhận/từ chối của Sup và modal công bố phân đoạn. | Mở | [AlignmentSidebar](../../src/pages/%28pm%29/alignment/AlignmentSidebar.tsx) · [AlignmentModals](../../src/pages/%28pm%29/alignment/AlignmentModals.tsx) · [AlignmentAddBranchModal](../../src/pages/%28pm%29/alignment/AlignmentAddBranchModal.tsx) · [AlignmentSegments](../../src/pages/%28pm%29/AlignmentSegments.tsx) |
| R12, R13, R65, R66 | 14 | P04 | Lớp bản đồ công bố, lý do công bố, trang lớp kế tiếp. Chọn cấu hình thiết kế/hoàn công, nguồn ghi nhận, chọn tấm trên bản đồ, sửa và lưu theo quyền. Deep link giữ `roadSectionId`, `routeVersionId`, `segmentSetId`, `layoutId`, `publicationId`. | Mở | [MapPublicationPanel](../../src/pages/%28pm%29/alignment/MapPublicationPanel.tsx) · [AsBuiltPanel](../../src/pages/%28pm%29/alignment/AsBuiltPanel.tsx) · [useGeometryReadModel](../../src/pages/%28pm%29/alignment/useGeometryReadModel.ts) |
| R14, R67 | 15 | P05 | Ngày/tuần/tháng/danh sách, khoảng trước/sau/hôm nay, lọc ALL/TASK/PLAN, tìm, chọn dự án. URL lưu `flightView`, `flightFilter`, `flightProject`, `flightSearch`, `flightDate`, `highlightCode`. | Mở | [SurveyRequests](../../src/pages/%28pm%29/SurveyRequests.tsx) · [SurveyTable](../../src/pages/%28pm%29/surveys/SurveyTable.tsx) · [SurveyCalendar](../../src/pages/%28pm%29/surveys/SurveyCalendar.tsx) · [surveyListNavigation](../../src/pages/%28pm%29/surveys/surveyListNavigation.ts) |
| R14, R67 | 16 | P05 | Chi tiết `surveyRecordId` + `surveyRecordKind`, phạm vi, lịch occurrence, kế hoạch/nhiệm vụ gốc/bổ sung. PM xem dataset, thao tác nhiệm vụ, hoàn tất task/plan. Sup xem video nguồn theo quyền. | Một phần · R67 TASK đến “Phạm vi khảo sát” (P05) | [SurveyRecordDetailModal](../../src/pages/%28pm%29/surveys/SurveyRecordDetailModal.tsx) · [SurveyOccurrenceSchedule](../../src/pages/%28pm%29/surveys/SurveyOccurrenceSchedule.tsx) · [SurveyRecordActions](../../src/pages/%28pm%29/surveys/SurveyRecordActions.tsx) · [SupSourceVideo](../../src/pages/%28pm%29/surveys/SupSourceVideo.tsx) |
| R14, R67 | 17 | P01/P05 | Bản nộp `datasetId`, `assessmentId`, tệp chứng cứ, thời đoạn, đánh giá/khóa baseline, cấu hình/lượt xử lý AI, mở kết quả. Xem/tải video nguồn. Tách ca PM xử lý dataset khỏi Sup chỉ xem nguồn. | Kiểm thử chia sẻ query PM (P01-F), UI mở | [SurveyDatasetPanel](../../src/pages/%28pm%29/surveys/SurveyDatasetPanel.tsx) · [AiRunTracker](../../src/pages/%28pm%29/surveys/AiRunTracker.tsx) · [SourceVideoPanel](../../src/pages/%28pm%29/surveys/SourceVideoPanel.tsx) · [SupSourceVideo](../../src/pages/%28pm%29/surveys/SupSourceVideo.tsx) |
| R15 | 18 | P05 | Chọn dự án/tuyến, mốc phân đoạn, loại khảo sát, lịch một lần/định kỳ, bảo hành, người vận hành, hạn, bản đồ hành lang. Xử lý xung đột hoặc mở kế hoạch đã tồn tại, xem kết quả plan/task và deep link trở lại. Đầu vào `project`/`projectId`, `startKm`, `endKm`. | Mở | [CreateSurvey](../../src/pages/%28pm%29/CreateSurvey.tsx) · [CreateSurveyForm](../../src/pages/%28pm%29/create-survey/CreateSurveyForm.tsx) · [FlightCorridorMap](../../src/pages/%28pm%29/create-survey/FlightCorridorMap.tsx) |
| R62 | 19 | P05 | Lọc thiết bị theo trạng thái, mở chi tiết hoặc form đăng ký/chỉnh sửa, kiểm tra phiên bản đọc, đối chiếu lệnh đang chờ. | Mở | [DroneRegistry](../../src/pages/%28sup%29/DroneRegistry.tsx) |
| R16, R17, R18, R19, R68, R69, R70, R71 | 20 | P01/P05 | Mở route legacy với ID hoặc thiếu ID và deep link có `run`, `work`, `job`, `dataset`, `det`. Chọn/lọc detection, ưu tiên mục ngoài trang đầu, thử lại từng mục, Back và F5. | Một phần · Sup job 156 và Back. PM job 252, retry chi tiết và chọn bốn mục. | [DroneMissionAIReview](../../src/pages/%28pm%29/DroneMissionAIReview.tsx) · [MissionTriageList](../../src/pages/%28pm%29/drone-review/MissionTriageList.tsx) · [Benchmark](BENCHMARK.md) |
| R16, R17, R18, R19, R68, R69, R70, R71 | 21 | P01 | Phát/tua/tốc độ/toàn màn hình, overlay, GPS, bản đồ corridor, dialog ảnh gốc và retry. Thử chọn hai detection liên tiếp khi media/facts vẫn đang tải. | Một phần · probe Sup 3 frame, chưa đo toàn UI (P01-E) | [MissionViewer](../../src/pages/%28pm%29/drone-review/MissionViewer.tsx) · [MissionViewport](../../src/pages/%28pm%29/drone-review/MissionViewport.tsx) · [DetectionFrameDialog](../../src/pages/%28pm%29/drone-review/DetectionFrameDialog.tsx) |
| R16, R17, R18, R19, R68, R69, R70, R71 | 22 | P01/P06 | Panel quyết định gắn với detection. PM mở đối chiếu, giữ mới/liên kết/từ chối, kiểm reason, đọc lại/khóa và chuyển sang verify-a. Sup kiểm trạng thái đọc và giới hạn quyền. | Chờ fixture quyền ghi PM và Sup có disposition/Defect liên kết | [DroneMissionAIReview](../../src/pages/%28pm%29/DroneMissionAIReview.tsx) · [DefectVerifyForm](../../src/pages/%28pm%29/defect-verify/DefectVerifyForm.tsx) · [CandidateComparison](../../src/pages/%28pm%29/ai-review/CandidateComparison.tsx) |
| R20, R72, R73 | 23 | P06 | Nguồn hồ sơ, tabs tất cả/chờ/đã gộp/cần đo/nghiêm trọng, lọc phạm vi/dự án/ưu tiên, tìm kiếm, chọn nhiều. Hồ sơ `caseId` → drawer → chọn `reportId` và `evidenceId`, phóng to ảnh, xem GPS và phân loại. | Một phần · Sup Case chưa có Defect, chỉ mốc phân loại (P06-A) | [ReviewFilterBar](../../src/pages/%28pm%29/ai-review/ReviewFilterBar.tsx) · [ReviewCasesTable](../../src/pages/%28pm%29/ai-review/ReviewCasesTable.tsx) · [ReviewDetailDrawer](../../src/pages/%28pm%29/ai-review/ReviewDetailDrawer.tsx) · [useCaseReportMedia](../../src/pages/%28pm%29/ai-review/useCaseReportMedia.tsx) |
| R20, R72, R73 | 24 | P06 | Điều phối nội bộ và bản đồ, chọn dự án/tuyến/bộ phân đoạn, xác nhận vị trí. So sánh phản ánh gần nhau, liên kết/gộp, ảnh nguồn, kết luận không có lỗi, yêu cầu bằng chứng hoặc công bố. Kiểm action thực sự xuất hiện theo role và trạng thái. | Mở | [ReviewModals](../../src/pages/%28pm%29/ai-review/ReviewModals.tsx) · [ReportRoutingPanel](../../src/pages/%28pm%29/ai-review/ReportRoutingPanel.tsx) · [DrawerDecisionForm](../../src/pages/%28pm%29/ai-review/DrawerDecisionForm.tsx) · [ReportDefectIntake](../../src/pages/%28pm%29/ai-review/ReportDefectIntake.tsx) |
| R21, R22, R23 | 25 | P01/P06 | Verify và verify-a bắt đầu ảnh đơn. Verify-b bắt đầu đa kỳ. Chuyển ảnh đơn/bbox, GIS hoặc hai kỳ, so nguồn, lịch sử/tạo liên kết tái diễn, quyết định và quay lại nguồn. Kiểm `dataset` và `project`. | Mở | [DefectDetailVerify](../../src/pages/%28pm%29/DefectDetailVerify.tsx) · [DefectVerifyForm](../../src/pages/%28pm%29/defect-verify/DefectVerifyForm.tsx) · [DefectTemporalComparison](../../src/pages/%28pm%29/defect-verify/DefectTemporalComparison.tsx) · [DefectRecurrenceForm](../../src/pages/%28pm%29/defect-verify/DefectRecurrenceForm.tsx) |
| R27, R76 | 26 | P07-A | Tìm/lọc nhiệm vụ và trang trước/sau. Mở `projectId`/`taskId`/`taskProjectId`/`highlightCode`. Theo liên kết report/defect, mở lightbox ảnh, chi tiết chính, bản nộp hiện hành, số đo, lịch sử và tác động. `tab=CONFLICTS` chuyển sang offline. | Một phần · Sup chỉ chuỗi GET bản nộp/lịch sử (P07-A) | [FieldTasks](../../src/pages/%28pm%29/FieldTasks.tsx) · [MeasurementsTab](../../src/pages/%28pm%29/field-tasks/MeasurementsTab.tsx) · [FieldTaskReadDetails](../../src/pages/%28pm%29/field-tasks/FieldTaskReadDetails.tsx) |
| R27, R76 | 27 | P07-A | PM mở form tạo nhiệm vụ từ Defect, chọn loại đo, crew, hạn, phạm vi. Xem/tái sử dụng ảnh phản ánh, quyết định thẩm định, giao/hủy nhiệm vụ, bổ sung lý do. Sup kiểm xem chứng cứ đã lưu, quyền trên từng action. | Mở | [MeasurementsTab](../../src/pages/%28pm%29/field-tasks/MeasurementsTab.tsx) · [FieldTaskReadDetails](../../src/pages/%28pm%29/field-tasks/FieldTaskReadDetails.tsx) · [ReuseSavedResult](../../src/pages/%28pm%29/field-tasks/ReuseSavedResult.tsx) |
| R28, R30, R77, R79 | 28 | P07-E | Thiết bị, gói mã hóa, quyền bàn giao, kết quả đồng bộ và chi tiết từng mục. Conflict-center mở sẵn kết quả (`initialSync`), thử chuyển tab/dự án. PM xem lô/lệnh, thu hồi thiết bị của mình. Sup chuẩn bị gói từ tệp, cấp/thu hồi quyền và xem tệp đồng bộ. | Mở | [OfflineCoordination](../../src/pages/%28pm%29/OfflineCoordination.tsx) · [OfflineSyncResults](../../src/pages/%28pm%29/OfflineSyncResults.tsx) · [OfflinePackagePrepare](../../src/pages/%28pm%29/OfflinePackagePrepare.tsx) · [OfflineSupervisorActions](../../src/pages/%28pm%29/OfflineSupervisorActions.tsx) |
| R29, R78 | 29 | P07-E | Alias `conflicts` chuyển `replace` về offline theo vai trò. Xác minh tab đầu ở đích và Back. | Mở | [App](../../src/App.tsx) · [OfflineCoordination](../../src/pages/%28pm%29/OfflineCoordination.tsx) |
| R31, R32, R74, R75 | 30 | P07-C | Lọc dự án/crew/trạng thái, chọn item/Defect. `projectId`, `defectId`/`itemId`, `open=prepare` mở bước chuẩn bị. Đọc nguồn, FIELD, phạm vi/checklist, form phát lệnh và readback. | Một phần · probe HTTP Sup, nguồn Defect trả 403 (P07-B) | [FastTrackDispatch](../../src/pages/%28pm%29/FastTrackDispatch.tsx) · [useFastTrackState](../../src/pages/%28pm%29/fast-track/useFastTrackState.ts) · [FastTrackModals](../../src/pages/%28pm%29/fast-track/FastTrackModals.tsx) · [DefectDetailModal](../../src/pages/%28pm%29/fast-track/DefectDetailModal.tsx) |
| R31, R32, R74, R75 | 31 | P07-C | Chính sách nháp/đã ban hành, modal điều chỉnh, nhật ký độ phủ và lịch sử chính sách. Form xác nhận độ phủ, chọn hồ sơ bàn giao/nguồn bảo hành, tải lên/preview tệp, đối chiếu khi có lệnh chờ. | Mở | [PolicySection](../../src/pages/%28pm%29/fast-track/PolicySection.tsx) · [PolicyModal](../../src/pages/%28pm%29/fast-track/PolicyModal.tsx) · [RoadCoverageConfirmModal](../../src/pages/%28pm%29/fast-track/RoadCoverageConfirmModal.tsx) · [HandoverAttachCard](../../src/pages/%28pm%29/fast-track/HandoverAttachCard.tsx) |
| R24, R25, R85, R87 | 32 | P07-B | Kiểm từng redirect tạo/trình của PM và danh sách/từ chối của Sup tới danh sách proposals đúng role. Không lấy alias reject làm bằng chứng đã từ chối hạng mục. | Mở | [App](../../src/App.tsx) |
| R33, R35, R37, R80, R82, R84 | 33 | P07-B | Danh sách gói, tabs trạng thái, tìm kiếm, phân trang, chọn dự án và hồ sơ qua `repairPackageId`. PM mở form tạo, chọn luồng, Defect, phương án, checklist và nguồn FIELD. | Chờ modal có Defect và FIELD cùng đọc được (P07-B) | [RepairProposals](../../src/pages/%28pm%29/RepairProposals.tsx) · [ProposalFilterBar](../../src/pages/%28pm%29/repair-proposals/ProposalFilterBar.tsx) · [CreateProposalModal](../../src/pages/%28pm%29/repair-proposals/CreateProposalModal.tsx) · [ProposalSourcePanel](../../src/pages/%28pm%29/repair-proposals/ProposalSourcePanel.tsx) |
| R33, R35, R37, R80, R82, R84 | 34 | P07-B | Modal chi tiết, danh sách hạng mục, bản nộp/ảnh và quyết định. Sup phê duyệt hạng mục đủ điều kiện. Xử lý ngoại lệ, chỉ định người nhận thông báo. Khu chuyển giao có tabs chuyển/nhận nghĩa vụ, xem hạng mục và xuất hồ sơ. | Mở | [ProposalDetailModal](../../src/pages/%28pm%29/repair-proposals/ProposalDetailModal.tsx) · [RepairItemActions](../../src/pages/%28pm%29/repair-proposals/RepairItemActions.tsx) · [ObligationTransferPanel](../../src/pages/%28pm%29/repair-proposals/ObligationTransferPanel.tsx) · [ResponsibilityItemPanel](../../src/pages/%28pm%29/repair-proposals/ResponsibilityItemPanel.tsx) |
| R34, R36, R38, R81, R83, R86 | 35 | P07-B | Trang chi tiết theo ID, `projectId`/`itemId`, lọc hạng mục theo tình trạng, ảnh phóng to, phê duyệt nhanh hết mục hợp lệ qua modal Sup. PM kiểm khóa quyết định và đường giao việc. | Mở | [ProposalApprovalDetail](../../src/pages/%28sup%29/ProposalApprovalDetail.tsx) · [ApprovalItemsTable](../../src/pages/%28sup%29/proposal-approval/ApprovalItemsTable.tsx) · [ApprovalModals](../../src/pages/%28sup%29/proposal-approval/ApprovalModals.tsx) · [useProposalApprovalState](../../src/pages/%28sup%29/proposal-approval/useProposalApprovalState.ts) |
| R26 | 36 | P07-B | Chọn hạng mục nguồn qua `projectId`, `packageId`, `itemId`, xem nguồn Defect, chọn crew, hạn và biện pháp an toàn, đối chiếu lệnh giao việc. | Mở | [AssignCrew](../../src/pages/%28pm%29/AssignCrew.tsx) |
| R43, R88 | 37 | P07-D | Danh sách nghiệm thu, tìm theo `q`, lọc `status`/`projectId`, xem ảnh đại diện rồi mở hạng mục và quay lại đúng bộ lọc. | Mở | [AcceptanceList](../../src/pages/%28sup%29/AcceptanceList.tsx) · [PackageThumbs](../../src/pages/%28sup%29/evidence-closeout/PackageThumbs.tsx) |
| R39, R40, R41, R42, R44, R89, R95, R96 | 38 | P07-D | Dùng ID/batchId hoặc kiểm thiếu định danh. `itemId`/`projectId`, chọn hạng mục, trước/sau hoặc slider, phóng to ảnh, chọn hai bản nộp từ lịch sử, tiêu chí kỹ thuật và bằng chứng. | Mở | [EvidenceCloseoutDetail](../../src/pages/%28sup%29/EvidenceCloseoutDetail.tsx) · [ComparisonViewer](../../src/pages/%28sup%29/evidence-closeout/ComparisonViewer.tsx) · [SubmissionHistoryPanel](../../src/pages/%28sup%29/evidence-closeout/SubmissionHistoryPanel.tsx) |
| R39, R40, R41, R42, R44, R89, R95, R96 | 39 | P07-D | Modal góp ý/bổ sung, xác nhận theo luồng thường hoặc nhanh và role, đóng khiếm khuyết, đối soát lệnh. Modal xuất PDF/A, ZIP, tùy chọn tệp gốc. Kiểm điều kiện nút/hồ sơ tại UI. | Mở | [ActionButtons](../../src/pages/%28sup%29/evidence-closeout/ActionButtons.tsx) · [CloseoutModals](../../src/pages/%28sup%29/evidence-closeout/CloseoutModals.tsx) · [DefectClosurePanel](../../src/pages/%28sup%29/evidence-closeout/DefectClosurePanel.tsx) |
| R90, R107 | 40 | P07-D | `field-acceptance` và `signoff` chuyển danh sách acceptance Sup. Kiểm redirect và bước chọn hạng mục trước mọi hành động. | Mở | [App](../../src/App.tsx) · [AcceptanceList](../../src/pages/%28sup%29/AcceptanceList.tsx) |
| R45, R91 | 41 | P08-E | Chọn dự án, dataset, work và detection, xem khung hình và thông số. PM có panel gán nhãn huấn luyện và xuất nhãn theo manifest. Sup xem thông tin phát hiện trong phạm vi được phép. | Mở | [ResearchWorkspace](../../src/pages/%28sup%29/research/ResearchWorkspace.tsx) · [TrainingLabelsPanel](../../src/pages/%28sup%29/research/TrainingLabelsPanel.tsx) · [TrainingExportPanel](../../src/pages/%28sup%29/research/TrainingExportPanel.tsx) |
| R46, R92 | 42 | P08-E | RPT-09 mở kiểm định thực nghiệm theo dự án, chi tiết lượt AI, bảng cặp mẫu và bộ lọc, lịch sử lượt kiểm định, trạng thái job và quyền chạy/xuất. PM có panel nhãn khi đã chọn dự án. | Mở | [ResearchValidation](../../src/pages/%28sup%29/ResearchValidation.tsx) · [AiRunDetailPanel](../../src/pages/%28sup%29/research/AiRunDetailPanel.tsx) · [TrainingLabelsPanel](../../src/pages/%28sup%29/research/TrainingLabelsPanel.tsx) |
| R47, R93 | 43 | P08-C | Nhật ký dự án và trang sự kiện, lọc loại/khoảng thời gian, chọn chi tiết sự kiện, đổi dự án khi đang đọc. | Mở | [ProjectAuditTrail](../../src/pages/%28sup%29/audit-trail/ProjectAuditTrail.tsx) · [AuditTrail](../../src/pages/%28sup%29/AuditTrail.tsx) |
| R48, R94 | 44 | P08-C | RPT-10 chọn nhánh LegacyAuditTrail theo pathname. Lọc nhiều dự án hoặc từng dự án, khoảng thời gian/từ khóa, mở sự kiện. | Mở | [AuditTrail](../../src/pages/%28sup%29/AuditTrail.tsx) |
| R49, R98 | 45 | P08-D | ReportingMenu chọn dự án/kỳ/phạm vi/đoạn, reload tổng hợp, bản đồ, lịch sử dự án và tham chiếu chỉ số. Tabs nguồn/xuất. Mở thống kê chi tiết, quan hệ nguồn hoặc form xuất PDF/ZIP, theo dõi job, mở manifest/tải về. | Một phần · R98 KPI và readback sau “Tải lại tổng hợp” (P02) | [ReportingMenu](../../src/pages/%28sup%29/risk-analytics/ReportingMenu.tsx) · [StatisticsMenuPanel](../../src/pages/%28sup%29/risk-analytics/StatisticsMenuPanel.tsx) · [DossierMenuPanel](../../src/pages/%28sup%29/risk-analytics/DossierMenuPanel.tsx) |
| R50, R97 | 46 | P08-D | RiskAnalytics lọc kỳ/phạm vi, chỉ số và lịch sử, thống kê, suy thoái, bảng hồ sơ có sắp xếp/phân trang. Modal khoảng thời gian, yêu cầu xuất và chi tiết manifest, tải theo trạng thái. | Một phần · regression dùng chung tuyến với ReportingMenu, đối chiếu runtime còn mở | [RiskAnalytics](../../src/pages/%28sup%29/RiskAnalytics.tsx) · [RiskModals](../../src/pages/%28sup%29/risk-analytics/RiskModals.tsx) · [ReportingMetricsPanel](../../src/pages/%28sup%29/risk-analytics/ReportingMetricsPanel.tsx) · [DefectStatisticsPanel](../../src/pages/%28sup%29/risk-analytics/DefectStatisticsPanel.tsx) |
| R51, R52, R53, R54, R99, R100, R101, R102, R103 | 47 | P08-C | Ban đầu tab lưu trữ/phong tỏa. Chi tiết hồ sơ dự án, kết quả đánh giá/tệp, căn cứ, thiết lập/gỡ phong tỏa theo quyền. Tab danh mục khiếm khuyết có reader PM và giao diện quản trị theo role. | Mở | [SystemControl](../../src/pages/%28sup%29/SystemControl.tsx) · [useSystemControlState](../../src/pages/%28sup%29/system-control/useSystemControlState.ts) · [ProjectRetentionDetailModal](../../src/pages/%28sup%29/system-control/ProjectRetentionDetailModal.tsx) · [DefectCatalogTab](../../src/pages/%28sup%29/system-control/DefectCatalogTab.tsx) |
| R55, R56, R104, R105 | 48 | P08-A | Lọc/tìm nhân sự, mở hồ sơ/lịch sử phân công, modal thêm/mời hoặc chuyển PM theo quyền. Chỉnh nhân sự/đơn vị, đình chỉ/khôi phục và đặt lại mật khẩu theo quyền. | Mở | [PersonnelManagement](../../src/pages/%28sup%29/PersonnelManagement.tsx) · [AccountsTab](../../src/pages/%28sup%29/system-control/AccountsTab.tsx) · [AddPersonnelModal](../../src/pages/%28sup%29/system-control/AddPersonnelModal.tsx) · [UserDetailModal](../../src/pages/%28sup%29/system-control/UserDetailModal.tsx) |
| R57, R106 | 49 | P08-A | Trang hồ sơ riêng. Tabs hồ sơ/bảo mật, đọc điện thoại, tên và dự án phụ trách, đổi tên hoặc mật khẩu, xử lý lỗi/retry. | Mở | [ProfilePage](../../src/pages/%28pm%29/ProfilePage.tsx) · [ProfilePasswordRecovery](../../src/components/common/ProfilePasswordRecovery.tsx) |
| R58, R108 | 50 | P08-B | Feed lọc ưu tiên/chưa đọc, tìm, mở chi tiết, đánh dấu đã đọc và theo deep link. Khu tiếp nhận/phân công, chỉ định giám sát/người phụ trách, đọc bản tóm tắt tuần qua `digestProject`, `digestId`, `dutyProject`, `clockId`. | Mở | [NotificationsHandoffHub](../../src/pages/%28pm%29/NotificationsHandoffHub.tsx) · [NotificationsFeed](../../src/pages/%28pm%29/notifications/NotificationsFeed.tsx) · [DutyPanel](../../src/pages/%28pm%29/notifications/DutyPanel.tsx) |

**Điểm cần phân biệt khi chạy**

- R14/R67 truyền `serverReadOnly` vào bảng. Handler mang tên `onOpenSimulator` gọi `openDetail(mission)`. Modal simulator vẫn có trong cây JSX. Cần truy được thao tác mở thực tế trước khi đưa simulator vào mẫu đo của danh sách server. [SurveyRequests](../../src/pages/%28pm%29/SurveyRequests.tsx)
- R27/R76 có form mô phỏng nộp số đo và hàm `handleOpenSubmitModal`. Tại SHA kiểm kê, tên hàm chỉ xuất hiện ở khai báo trong `MeasurementsTab`. Ca nộp số đo từ màn này chưa có entry point được xác định. [MeasurementsTab](../../src/pages/%28pm%29/field-tasks/MeasurementsTab.tsx)
- Component `ProposalModals` nhận props preview PDF cũ nhưng chỉ render `CreateProposalModal`. Kiểm PDF/ZIP từ điểm xuất hồ sơ có trong giao diện chi tiết hoặc khu chuyển giao. [ProposalModals](../../src/pages/%28pm%29/repair-proposals/ProposalModals.tsx) · [RepairExportPanel](../../src/pages/%28pm%29/repair-proposals/RepairExportPanel.tsx)
- R20/R72/R73 còn có `RequestSurveyModal` trong `ReviewModals`. Cần chứng minh thao tác mở từ drawer với hồ sơ/role phù hợp. Với form đang sửa hoặc cập nhật, kiểm đóng/chuyển bản ghi/Back và logic xác nhận rời hồ sơ. [ReviewModals](../../src/pages/%28pm%29/ai-review/ReviewModals.tsx) · [CaseNavigationGuard](../../src/pages/%28pm%29/ai-review/CaseNavigationGuard.tsx)

R28/R77 đã đo mở ngay, đổi dự án, quay lại, F5 và 5 lần vào lại qua sidebar cho mỗi role trên hai build. Fixture trả danh sách thiết bị rỗng. Alias, conflict và thiết bị có dữ liệu vẫn mở. Dashboard hai role và chọn detection đã có mẫu scope thật. [Benchmark](BENCHMARK.md)

AI Review PM/Sup dùng chung MissionViewport tại `ea95e39`; kiểm thử logic trình bày frame đã đạt, runtime PM/Sup còn mở. Dashboard Sup tại `76c46fd` hiển thị chỉ số hạng mục đầy đủ theo phạm vi hoặc trạng thái không khả dụng. [Acceptance](ACCEPTANCE.md)

## Runtime follow-up 06/12/2026

- Dashboard Sup: catalog có 8 dự án, KPI hạng mục và chiều dài không sẵn sàng đầy đủ. T1 2247 ms. Route đã vào và xác minh một phần runtime.
- AI PM deep link `/pm/drone-mission/:id`: xác minh session 200 và đúng pathname. Timeout khi danh sách chưa xuất hiện, chưa nghiệm thu video/selection. Các route, tab/modal còn mở được giữ nguyên trạng thái phía trên.

P04 R12/R65 (nhóm 12): Sup mở hai project có đúng scope, canvas và dữ liệu route; PM mở project đầu đúng scope. Chưa đủ Full Data Ready vì GET còn pending và lượt PM thứ hai timeout. R13/R66 và fixture version/publish vẫn mở.

P05 R67: thêm một lượt runtime Sup mở TASK và hiển thị phạm vi, API dataset phản hồi 200. R14/R67 chưa nghiệm thu đầy đủ lịch, PLAN, assessment, handoff và lượt PM.


- P06/T24 `/pm/ai-inbox` và `/sup/cases`: mở cùng Case trong phiên đã đăng nhập. Đối chiếu GET nguồn và quyền theo role. Chưa xác minh matching nhiều phản ánh, ảnh đã giải mã hoặc quyết định ghi trên fixture cho phép.

P07 R33/R35/R37 và R80/R82/R84 · Mục lượt thi công đã mở trên PM/Sup, đúng gói và history HTTP 200. Fixture trả 0 lượt, các modal khác và thao tác theo trạng thái tiếp tục theo nhóm 33–35.

P08 R91 → R92 / Sup nhóm 41–42. Mở Research rồi RPT-09 xác minh cùng 8 project và trạng thái nguồn kết quả. Ca PM R45/R46 và các bước nguồn, chi tiết lượt, bảng mẫu, training/export còn mở.

Gói sửa chữa PM/Sup, tab Hồ sơ nhận chuyển. Sup mở panel và đọc được lifecycle trên sáu dự án, trả rỗng hợp lệ. Hai lượt Sup và phiên PM gặp lỗi proxy. Ca chi tiết và ảnh của nghĩa vụ nhận chuyển giữ mở. [Benchmark](BENCHMARK.md) · [Blockers](BLOCKERS.md)

R57/R106, nhóm 49. Regression xác minh modal từ header có thể mở dữ liệu dù prefetch của trang Hồ sơ đang chờ. Ca runtime PM trên build mới đã mở modal nhưng GET hồ sơ và điện thoại gặp lỗi preview. Các nhánh lưu hồ sơ và đổi mật khẩu vẫn theo tiêu chí fixture ghi. [Acceptance](ACCEPTANCE.md)

P04 `/pm/projects/:id/alignment` và `/sup/projects/:id/alignment` dùng cùng vòng đời GET CRS và work-package. Đã xác minh chuyển phạm vi trên Sup và regression đổi phiên. Ca đọc đầy đủ Tim tuyến trên PM và công bố vẫn mở. [Acceptance](ACCEPTANCE.md)

P05 R14/R67: Playwright đối chiếu 21 ID trên Danh sách và bộ lọc TASK với API tại 8 dự án. PM và Sup đã kiểm lúc vào ngay và quay lại. Sup đã kiểm F5. PM F5, ô ngày theo timezone, các nhánh assessment và luồng ghi còn mở. [Benchmark](BENCHMARK.md)

P06 T24 trên `/pm/ai-inbox` và `/sup/cases` đã xác minh ảnh giải mã, GPS và thao tác phóng to. P07 mục lượt thi công trên Gói sửa chữa giữ đúng project/package/item và trạng thái chưa có lượt ở cả PM/Sup. [Acceptance](ACCEPTANCE.md)

## P05 — Form tạo khảo sát PM

`/pm/surveys/create?projectId=…` đã nghiệm thu đọc geometry, phân đoạn đã công bố và `max` của hạn hoàn thành trên dữ liệu Kênh Đông. Có trace đổi A → B → A, rời form khi đọc phân đoạn và đổi PM → Sup khi Operator đang chờ. Còn các thao tác chọn dải, nhập lý trình, lập lịch định kỳ và lệnh tạo thuộc T23. [Benchmark](BENCHMARK.md)

## Runtime bổ sung P05–P08

- Form khảo sát PM và Dự án dùng chung lượt đọc catalog khi điều hướng qua lại trong lúc GET còn chạy.
- Case PM/Sup đã mở fixture hai phản ánh. Luồng matching PM hiện kết quả cho hai phản ánh. Ca có Defect liên kết còn mở.
- Gói sửa chữa PM/Sup đã đọc lịch sử gói Normal thuộc đúng dự án hiện hành. Nhánh nhận chuyển cần fixture riêng.
- Thông báo và hồ sơ cá nhân đã đọc dữ liệu thật trên cả hai vai trò. Ca thao tác ghi vẫn theo ma trận nghiệm thu. [Acceptance](ACCEPTANCE.md) · [Benchmark](BENCHMARK.md)

P07/T26. `/pm/acceptance/:batchId` và `/sup/acceptance/:batchId` hủy GET chi tiết khi rời sang Hồ sơ cá nhân và bỏ lượt tải kế tiếp. Đã xác minh trên hai role với response thật. [Benchmark](BENCHMARK.md)

P07/T25. `/pm/fast-track` và `/sup/fast-track` đã đọc danh sách đúng scope. `/pm/field-tasks` và `/sup/field-tasks` đối chiếu số nhiệm vụ và mở đúng chi tiết, lịch sử. P08/T29. `/pm/audit-trail` đã đổi kỳ, mở sự kiện, đổi dự án và đóng chi tiết cũ. `/sup/audit-trail` còn lượt timeout response ở ca đổi dự án. [Benchmark](BENCHMARK.md)

P08/T28. `/pm/personnel` hiển thị danh sách nhân sự theo dự án, 0 GET danh bạ /users và ẩn nút gửi lời mời. `/sup/personnel` còn cần nghiệm thu runtime lúc mở lịch sử trong modal. P08/T29. `/pm/audit-trail` và `/sup/audit-trail` qua ca đổi kỳ, mở sự kiện và đổi dự án. [Benchmark](BENCHMARK.md)

P02/P06/P07 · Đọc runtime thêm trên `/pm/ai-inbox`, `/sup/cases`, `/pm/proposals` và `/sup/proposals` với cùng build và fixture thực. Lịch sử gói hiện trạng thái rỗng hợp lệ. Các nhánh gắn Defect và lượt thi công vẫn mở. [Benchmark](BENCHMARK.md)

P07/T26 · `/pm/acceptance/:batchId` và `/sup/acceptance/:batchId` đã hiển thị hạng mục thật `Confirmed`, bản nộp hiện hành và quyết định PM. Ca quyền ghi trên hạng mục chờ xác nhận vẫn cần nghiệm thu. [Benchmark](BENCHMARK.md)

P07/T26. `/pm/acceptance/:batchId` và `/sup/acceptance/:batchId` hiển thị lịch sử bản nộp Fast Track, một lượt thi công và đúng khóa vai trò trên hạng mục chờ PM xác nhận cuối. Cả hai qua ca “Đọc lại”. P08/T28. `/sup/personnel` đã mở modal chi tiết và hiển thị lịch sử phân công từ các GET thành công của cùng lượt mở. [Benchmark](BENCHMARK.md)

T25. `/pm/proposals` và `/sup/proposals` mở modal hồ sơ kết quả, kiểm hai số đo, tham chiếu bản nộp và tải từng ảnh. T27. Alias `conflict-center` của hai vai trò áp dụng đúng quyền tra cứu. Trang `offline` đọc lại thiết bị ở cùng dự án khi kết nối lại. [Benchmark](BENCHMARK.md)

P08/T29. `/pm/retention` và `/sup/system-control` đã mở danh mục thật, modal dự án, danh sách tệp và form căn cứ. `/sup/retention` là alias dùng cùng modal. Ca ghi còn mở. [Acceptance](ACCEPTANCE.md)

P06/T24. `/pm/ai-inbox` và `/sup/cases` đã mở đúng deep link Case có hai phản ánh. Chuyển ảnh, phóng to và xem GPS/người gửi đúng nguồn. [Acceptance](ACCEPTANCE.md)

P08 R45/R49/R50 và R91/R97/R98. PM đọc được ba dataset Kênh Đông, đúng panel xuất nhãn và cùng mã tuyến ở Báo cáo/Phân tích rủi ro. R91/R97/R98 của lượt Sup dừng ở WebSession. Các ca chọn mẫu nghiên cứu, mở manifest/tải hồ sơ và đối chiếu quyền còn mở. R31/R32/R74/R75 có runner alias, Back/Forward/F5. Lượt mới chưa đến được điều kiện dữ liệu Fast Track để tính kết quả về alias và viewport. [Benchmark](BENCHMARK.md)

T32 · R31/R32 giữ cùng dự án và bảy hồ sơ qua canonical, alias, Back, Forward và F5. R74/R75 giữ sáu hồ sơ qua canonical, alias, Back và Forward. R75 F5 còn mở tại WebSession. [Benchmark](BENCHMARK.md)

T32/T33/T36 trên `953eca8`. R74/R75 xác minh F5 Sup với hai hồ sơ trong cùng dự án Kênh Đông. R12 có ảnh hai viewport và năm vòng canvas PM, còn xác nhận đầy đủ phiên bản, geometry, phân đoạn và quyền thao tác. R65 thiếu lượt vòng đời bản đồ từ runner visual. R50 Phân tích rủi ro đọc danh mục export Kênh Đông rỗng, thao tác tải cần fixture đủ điều kiện. [Benchmark](BENCHMARK.md) · [Blockers](BLOCKERS.md)

R12/R65 · Reader geometry Tim tuyến có cleanup theo reference trên `8cf8e10`. Regression kiểm đổi phiên bản và rời màn. Runtime còn cần chọn phiên bản, phân đoạn, lớp công bố và đối chiếu canvas sau khi dữ liệu sẵn sàng. [Acceptance](ACCEPTANCE.md)
