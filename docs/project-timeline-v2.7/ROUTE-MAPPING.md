# ROUTE MAPPING & NAVIGATION MIGRATION — PROJECT TIMELINE V2.7

## 1. Canonical Routes & Legacy Redirects (Activity Log Replacement)
| Role | Canonical Route | Legacy Alias / Redirect | Behavior |
|---|---|---|---|
| **PM** | `/pm/project-timeline` | `/pm/audit-trail`, `/pm/rpt-10` | Redirect (`replace: true`) sang `/pm/project-timeline`, bảo toàn nguyên `search` (`?projectId=...`) và `hash` |
| **SUP** | `/sup/project-timeline` | `/sup/audit-trail`, `/sup/rpt-10` | Redirect (`replace: true`) sang `/sup/project-timeline`, bảo toàn nguyên `search` (`?projectId=...`) và `hash` |

### Navigation & Shell Updates
- `src/config/navigationCore.ts`: Đổi tên `pm-audit` & `sup-audit` từ `"Nhật ký hoạt động"` → `"Tiến trình dự án"`, cập nhật `path`, `matchPrefixes`, `aliases`, `keywords`, `description` cho Sidebar, Flyout, Breadcrumb và Command Palette.
- `src/components/layout/officeProjectRoute.ts`: Thêm `'project-timeline'`, `'audit-trail'`, `'rpt-10'` vào `scopedLists` để `OfficeProjectOutlet` tự động kiểm tra quyền dự án (`projectCatalogQuery`), gắn `?projectId=...` và chặn truy cập dự án ngoài phạm vi.
- `src/utils/routePrefetch.ts`: Chuyển preloader chunk sang `ProjectTimelinePage` và warm `projectCatalogQuery`.
- `src/pages/(pm)/project-overview/ProjectOverviewHeader.tsx`: Thêm nút điều hướng gọn `"Tiến trình dự án"` → `/{role}/project-timeline?projectId={id}` (không dựng bản timeline đầy đủ thứ hai trên Project Overview).

## 2. Title-Based Deep Links Inside Popups (Verified Against `src/App.tsx`)
| Entity | PM Route | SUP Route | Required IDs |
|---|---|---|---|
| Hồ sơ dự án / Đóng vận hành | `/pm/projects/:id` | `/sup/projects/:id` | `projectId` |
| Hồ sơ tim tuyến | `/pm/projects/:id/alignment?draftId=&roadSectionId=&routeVersionId=` | `/sup/projects/:id/alignment?draftId=&roadSectionId=&routeVersionId=` | `projectId` (+ optional refs) |
| Kế hoạch khảo sát (PLAN) | `/pm/surveys?projectId=&surveyRecordId=&surveyRecordKind=PLAN` | `/sup/surveys?projectId=&surveyRecordId=&surveyRecordKind=PLAN` | `projectId`, `planId` |
| Nhiệm vụ khảo sát (TASK) | `/pm/surveys?projectId=&surveyRecordId=&surveyRecordKind=TASK` | `/sup/surveys?projectId=&surveyRecordId=&surveyRecordKind=TASK` | `projectId`, `taskId` |
| Dataset khảo sát | `/pm/surveys?projectId=&surveyRecordId=&surveyRecordKind=TASK&datasetId=` | `/sup/surveys?projectId=&surveyRecordId=&surveyRecordKind=TASK&datasetId=` | `projectId`, `taskId`, `datasetId` |
| AI Processing | `/pm/surveys/:taskId?dataset=&work=&job=&det=` | `/sup/surveys/:taskId?dataset=&work=&job=&det=` | `taskId` (+ valid refs) |
| Hồ sơ phản ánh (Case) | `/pm/ai-inbox?projectId=&caseId=` | `/sup/cases?projectId=&caseId=` | `projectId`, `caseId` |
| Phát hiện hiện trường | `/pm/ai-inbox?projectId=&tab=field-observations` | `/sup/ai-inbox?projectId=&tab=field-observations` | `projectId` |
| Khiếm khuyết (Defect) | `/pm/ai-inbox/defects/:id` | `/sup/ai-inbox/defects/:id` | `defectId` |
| Công việc hiện trường (FIELD) | `/pm/field-tasks?projectId=&taskId=` | `/sup/field-tasks?projectId=&taskId=` | `projectId`, `taskId` |
| Gói sửa chữa | `/pm/proposals?projectId=&repairPackageId=` | `/sup/proposals?projectId=&repairPackageId=` | `projectId`, `packageId` |
| Fast Track | `/pm/fast-track?projectId=&defectId=` | `/sup/fast-track?projectId=&defectId=` | `projectId` (+ optional `defectId`) |
| Nghiệm thu gói | `/pm/acceptance/:batchId` | `/sup/acceptance/:batchId` | `packageId` (`batchId`) |

## 3. Back Navigation Restoration
- Trạng thái mở popup và nhánh đang mở được đồng bộ vào URL (`?projectId=&stage=&branch=`) với `{ replace: true }`. Khi bấm tiêu đề đi sang trang chức năng rồi nhấn Browser Back, ứng dụng khôi phục đúng dự án, mốc popup và nhánh đã mở từ TanStack Query cache mà không cần refetch toàn bộ.
