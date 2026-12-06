# Route Matrix

Đã đo một mốc dữ liệu qua giao diện ở R61 (KPI nghiệm thu Sup) và R64 (nhân sự trong chi tiết dự án Sup). Nghiệm thu toàn route và ca tương ứng của PM còn mở. Xem [Benchmark](BENCHMARK.md).

Nguồn đăng ký `src/App.tsx` tại `0d5dc23`. 111 entry có path hoặc index. Mỗi alias có dòng riêng. Trạng thái dưới đây chỉ phản ánh kiểm kê đăng ký route.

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
| R09 | PM | `/pm/dashboard` | PMDashboard | 103 | AUDITED |
| R10 | PM | `/pm/projects` | ProjectList | 104 | AUDITED |
| R11 | PM | `/pm/projects/:id` | ProjectOverview | 105 | AUDITED |
| R12 | PM | `/pm/projects/:id/alignment` | AlignmentSegments | 106 | AUDITED |
| R13 | PM | `/pm/alignment` | AlignmentSegments | 107 | AUDITED |
| R14 | PM | `/pm/surveys` | SurveyRequests | 108 | AUDITED |
| R15 | PM | `/pm/surveys/create` | CreateSurvey | 109 | AUDITED |
| R16 | PM | `/pm/surveys/:id` | DroneMissionAIReview | 110 | AUDITED |
| R17 | PM | `/pm/surveys/:id/review` | DroneMissionAIReview | 111 | AUDITED |
| R18 | PM | `/pm/drone-mission` | DroneMissionAIReview | 112 | AUDITED |
| R19 | PM | `/pm/drone-mission/:id` | DroneMissionAIReview | 113 | AUDITED |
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
| R33 | PM | `/pm/proposals` | RepairProposals | 127 | AUDITED |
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
| R47 | PM | `/pm/audit-trail` | AuditTrail | 141 | AUDITED |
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
- Kiểm kê tab, modal, drawer và form của các route còn lại đang mở. Mỗi route cần ca mở trực tiếp, quay lại, reload, lỗi/rỗng, quyền và nút thao tác phù hợp.

- AI review → Dashboard → browser Back đo đủ 156 ID Sup. `f43ebc8` dùng lại hai trang cache, vẫn GET work để xác minh attempt. Deep link PM với fixture 252, F5, chuyển nhanh giữa các detection và mở drawer vẫn cần ca runtime tương ứng.
R67 có phép đo chi tiết TASK Sup đến khi phần hình học của bản ghi hiển thị. R14 dùng chung mã và còn chờ nghiệm thu PM. R31/R74 dùng query thành viên theo scope thực tế. Xem [Benchmark](BENCHMARK.md).

- Hộp thư Sup → drawer phản ánh → Phân loại kỹ thuật đã đo trên một Case có phản ánh và chưa liên kết Defect. Mở hồ sơ có Defect liên kết, ảnh và ca PM còn chờ nghiệm thu.
- Nhiệm vụ đo hiện trường → chi tiết → lịch sử và bản nộp hiện hành đã đo chuỗi GET trên fixture Sup. Các mốc sẵn sàng của modal, ảnh và luồng PM còn mở. Xem [Benchmark](BENCHMARK.md).
- Khối nguồn khiếm khuyết trong modal tạo gói Normal và chi tiết Fast Track dùng chung hai reader độc lập. Mốc modal còn chờ fixture đủ quyền. Xem [Blockers](BLOCKERS.md).
