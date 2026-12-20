/**
 * Pure navigation metadata, centralized route registry, breadcrumb hierarchy, and RBAC Command Palette definitions.
 * Zero React/DOM dependencies so both Vite/TypeScript and `node --test` can execute this module directly.
 */

export type NavRoleCode = 'PROJECT_MANAGER' | 'SUPERVISOR'

export type NavIconId =
  | 'dashboard'
  | 'projects'
  | 'alignment'
  | 'surveys'
  | 'inbox'
  | 'dispatch'
  | 'proposals'
  | 'acceptance'
  | 'fieldTasks'
  | 'offline'
  | 'reports'
  | 'research'
  | 'audit'
  | 'retention'
  | 'personnel'
  | 'drones'
  | 'notifications'
  | 'profile'
  | 'theme'
  | 'sidebar'

export type DynamicBreadcrumbSlot =
  | 'project'
  | 'survey'
  | 'defect'
  | 'proposal'
  | 'acceptance'

export type RoutePermissionTag =
  | 'PM_ONLY'
  | 'SUPERVISOR_ONLY'
  | 'PM_OR_SUPERVISOR'
  | 'SUPERVISOR_APPROVAL'

export interface NavSubItemCore {
  id: string
  label: string
  path: string
  matchPrefixes?: string[]
  iconId: NavIconId
  keywords?: string[]
  description?: string
}

export interface NavGroupCore {
  id: string
  title: string
  iconId: NavIconId
  directPath?: string
  keywords?: NavSubItemCore['keywords']
  description?: NavSubItemCore['description']
  items?: NavSubItemCore[]
}

export interface RouteRegistryNode {
  /** Unique route identity */
  id: string
  /** Role owning this route subtree */
  role: NavRoleCode
  /** Canonical path pattern (e.g. '/pm/projects/:id/alignment') */
  pattern: string
  /** Alternate / legacy path patterns resolving to this same route node */
  aliases?: string[]
  /** Explicit business parent route id (`null` only for role dashboard) */
  parentId: string | null
  /** Default / fallback display label */
  label: string
  /** Sidebar item id (direct group id or sub-item id) highlighted when active */
  sidebarItemId: string | null
  /** Sidebar group id that owns this route */
  navGroupId: string
  /** Permission tag synchronized with ProtectedRoute and useRoleAccess */
  permission: RoutePermissionTag
  /** Full-bleed workspace flag (GIS maps, AI split reviewers, evidence viewer) */
  isFullBleed?: boolean
  /** Dynamic entity slot that can enrich this crumb label once fetched */
  dynamicSlot?: DynamicBreadcrumbSlot
  /** Valid navigation destination builder when this node appears as an ancestor */
  buildPath?: (params: Record<string, string>) => string
}

export interface BreadcrumbCore {
  id: string
  label: string
  href?: string
  isHome?: boolean
  isCurrent?: boolean
  dynamicSlot?: DynamicBreadcrumbSlot
}

export interface RouteMeta {
  routeId: string
  workspaceLabel: string
  groupTitle: string
  pageTitle: string
  basePath: '/pm' | '/sup'
  dashboardPath: '/pm/dashboard' | '/sup/dashboard'
  sidebarItemId: string | null
  navGroupId: string | null
  allowedRoles: NavRoleCode[]
  permission: RoutePermissionTag
  params: Record<string, string>
  breadcrumbs: BreadcrumbCore[]
  isFullBleed: boolean
}

export interface ResolveRouteOptions {
  dynamicLabels?: Partial<Record<DynamicBreadcrumbSlot, string>>
  currentLabel?: string
}

export interface CommandSpecCore {
  id: string
  label: string
  description: string
  group: string
  iconId: NavIconId
  path?: string
  action?: 'toggle-theme' | 'toggle-sidebar'
  keywords: string[]
  shortcut?: string
  roles: NavRoleCode[] | 'ALL'
}

export const ROLE_DASHBOARD_PATH: Record<NavRoleCode, '/pm/dashboard' | '/sup/dashboard'> = {
  PROJECT_MANAGER: '/pm/dashboard',
  SUPERVISOR: '/sup/dashboard',
}

export function getRoleDashboardPath(role: string | undefined): '/pm/dashboard' | '/sup/dashboard' {
  return role === 'SUPERVISOR' ? '/sup/dashboard' : '/pm/dashboard'
}

export const PM_NAV_GROUPS: NavGroupCore[] = [
  {
    id: 'dashboard',
    title: 'Tổng quan',
    iconId: 'dashboard',
    items: [
      {
        id: 'dashboard',
        label: 'Bảng điều hành',
        path: '/pm/dashboard',
        iconId: 'dashboard',
        keywords: ['tong quan', 'dashboard', 'trang chu'],
        description: 'Bảng điều hành Chỉ huy trưởng dự án',
      },
      {
        id: 'pm-projects',
        label: 'Danh mục dự án',
        path: '/pm/projects',
        iconId: 'projects',
        keywords: ['du an', 'bao hanh', 'cong trinh'],
        description: 'Quản lý tuyến đường & hồ sơ bảo hành',
      },
    ],
  },
  {
    id: 'pm-alignment',
    title: 'Tim tuyến & Phân đoạn',
    iconId: 'alignment',
    directPath: '/pm/alignment',
    keywords: ['gis', 'ban do', 'ly trinh', 'km', 'tuyen'],
    description: 'Bản đồ tim tuyến GIS & phân đoạn lý trình',
  },
  {
    id: 'surveys',
    title: 'Khảo sát & Tiếp nhận',
    iconId: 'surveys',
    items: [
      {
        id: 'pm-surveys',
        label: 'Đợt bay Drone',
        path: '/pm/surveys',
        matchPrefixes: ['/pm/surveys', '/pm/drone-mission', '/pm/defects'],
        iconId: 'surveys',
        keywords: ['khao sat', 'drone', 'bay', 'nhiem vu', 'ai'],
        description: 'Lịch bay Drone & thẩm định kết quả AI',
      },
      {
        id: 'pm-ai-inbox',
        label: 'Hộp thư tiếp nhận lỗi',
        path: '/pm/ai-inbox',
        iconId: 'inbox',
        keywords: ['ai', 'inbox', 'hu hong', 'canh bao'],
        description: 'Hàng đợi hư hỏng AI phát hiện chờ xác minh',
      },
      {
        id: 'pm-defect-stock',
        label: 'Kho lỗi',
        path: '/pm/defect-stock',
        iconId: 'inbox',
        keywords: ['kho loi', 'khuyet tat', 'gom diem sua'],
        description: 'Xác minh nguồn, tra cứu khiếm khuyết và xem đề xuất gom',
      },
      {
        id: 'pm-fast-track',
        label: 'Điều phối nhanh',
        path: '/pm/fast-track',
        matchPrefixes: ['/pm/fast-track', '/pm/dispatch'],
        iconId: 'dispatch',
        keywords: ['khan cap', 'fast track', 'dieu phoi'],
        description: 'Xử lý điểm hư hỏng nghiêm trọng khẩn cấp',
      },
    ],
  },
  {
    id: 'construction',
    title: 'Sửa chữa & Hiện trường',
    iconId: 'proposals',
    items: [
      {
        id: 'pm-proposals',
        label: 'Gói sửa chữa',
        path: '/pm/proposals',
        matchPrefixes: ['/pm/proposals', '/pm/work-packages', '/pm/repair-batches'],
        iconId: 'proposals',
        keywords: ['goi sua chua', 'de xuat', 'ho so', 'thi cong'],
        description: 'Lập đề xuất kỹ thuật & theo dõi gói sửa chữa',
      },
      {
        id: 'pm-acceptance',
        label: 'Nghiệm thu',
        path: '/pm/acceptance',
        matchPrefixes: ['/pm/acceptance', '/pm/evidence-closeout', '/pm/work-orders'],
        iconId: 'acceptance',
        keywords: ['nghiem thu', 'dong dot', 'hoan thanh', 'minh chung'],
        description: 'Hồ sơ minh chứng trước/sau & đóng đợt sửa chữa',
      },
      {
        id: 'pm-field-tasks',
        label: 'Đo đạc hiện trường',
        path: '/pm/field-tasks',
        iconId: 'fieldTasks',
        keywords: ['do dac', 'hien truong', 'dien tich', 'm2'],
        description: 'Nhiệm vụ đo đạc khối lượng sửa chữa thực địa',
      },
      {
        id: 'pm-offline',
        label: 'Thiết bị ngoại tuyến',
        path: '/pm/offline',
        matchPrefixes: ['/pm/offline', '/pm/conflicts', '/pm/conflict-center'],
        iconId: 'offline',
        keywords: ['offline', 'dong bo', 'xung dot'],
        description: 'Xử lý xung đột đồng bộ dữ liệu hiện trường',
      },
    ],
  },
  {
    id: 'reports',
    title: 'Báo cáo & Hồ sơ',
    iconId: 'reports',
    items: [
      {
        id: 'pm-reports',
        label: 'Báo cáo KPI',
        path: '/pm/reports',
        matchPrefixes: ['/pm/reports', '/pm/risk-analytics'],
        iconId: 'reports',
        keywords: ['kpi', 'bao cao', 'rui ro', 'thong ke'],
        description: 'Tổng hợp chỉ số SLA, tiến độ & rủi ro bảo hành',
      },
      {
        id: 'pm-audit',
        label: 'Tiến trình dự án',
        path: '/pm/project-timeline',
        matchPrefixes: ['/pm/project-timeline', '/pm/audit-trail', '/pm/rpt-10'],
        iconId: 'audit',
        keywords: ['tien trinh', 'timeline', 'du an', 'audit', 'rpt-10'],
        description: 'Theo dõi 7 mốc tiến trình dự án, đợt bay Drone, sửa chữa & nghiệm thu',
      },
      {
        id: 'pm-retention',
        label: 'Lưu trữ hồ sơ',
        path: '/pm/retention',
        matchPrefixes: ['/pm/retention', '/pm/system-control', '/pm/wf-12', '/pm/legal-hold'],
        iconId: 'retention',
        keywords: ['luu tru', 'phap ly', 'wf-12', 'retention'],
        description: 'Chính sách lưu trữ dài hạn & tạm giữ hồ sơ',
      },
      {
        id: 'pm-personnel',
        label: 'Nhân sự dự án',
        path: '/pm/personnel',
        matchPrefixes: ['/pm/personnel', '/pm/team'],
        iconId: 'personnel',
        keywords: ['nhan su', 'to doi', 'thanh vien'],
        description: 'Quản lý nhân sự điều hành & tổ đội sửa chữa',
      },
      {
        id: 'pm-notifications',
        label: 'Thông báo',
        path: '/pm/notifications',
        iconId: 'notifications',
        keywords: ['thong bao', 'ban giao', 'nhac viec'],
        description: 'Trung tâm thông báo nghiệp vụ & nhắc việc',
      },
      {
        id: 'pm-profile',
        label: 'Hồ sơ cá nhân',
        path: '/pm/profile',
        iconId: 'profile',
        keywords: ['ho so', 'tai khoan', 'ca nhan'],
        description: 'Thông tin tài khoản & phân quyền Chỉ huy trưởng',
      },
    ],
  },
]

export const SUP_NAV_GROUPS: NavGroupCore[] = [
  {
    id: 'dashboard',
    title: 'Tổng quan',
    iconId: 'dashboard',
    items: [
      {
        id: 'dashboard',
        label: 'Bảng điều hành',
        path: '/sup/dashboard',
        iconId: 'dashboard',
        keywords: ['tong quan', 'dashboard', 'trang chu'],
        description: 'Bảng điều hành giám sát tổng hợp',
      },
      {
        id: 'sup-projects',
        label: 'Danh mục dự án',
        path: '/sup/projects',
        iconId: 'projects',
        keywords: ['du an', 'bao hanh', 'giam sat'],
        description: 'Danh sách dự án bảo hành thuộc quyền giám sát',
      },
    ],
  },
  {
    id: 'sup-alignment',
    title: 'Thẩm duyệt tim tuyến',
    iconId: 'alignment',
    directPath: '/sup/alignment',
    keywords: ['gis', 'tim tuyen', 'tham duyet', 'ly trinh'],
    description: 'Kiểm tra hình học tim tuyến & phân đoạn đường',
  },
  {
    id: 'surveys',
    title: 'Khảo sát & Tiếp nhận',
    iconId: 'surveys',
    items: [
      {
        id: 'sup-cases',
        label: 'Tiếp nhận phản ánh',
        path: '/sup/cases',
        matchPrefixes: ['/sup/cases', '/sup/ai-inbox'],
        iconId: 'inbox',
        keywords: ['phan anh', 'vu viec', 'tiep nhan', 'case'],
        description: 'Tổng hợp phản ánh hiện trường & đề xuất xử lý',
      },
      {
        id: 'sup-surveys',
        label: 'Giám sát Drone',
        path: '/sup/surveys',
        matchPrefixes: ['/sup/surveys', '/sup/drone-mission'],
        iconId: 'surveys',
        keywords: ['giam sat', 'drone', 'khao sat', 'bay'],
        description: 'Theo dõi các đợt bay khảo sát & dữ liệu ảnh',
      },
      {
        id: 'sup-fast-track',
        label: 'Xử lý cấp bách',
        path: '/sup/fast-track',
        matchPrefixes: ['/sup/fast-track', '/sup/dispatch'],
        iconId: 'dispatch',
        keywords: ['cap bach', 'khan cap', 'fast track'],
        description: 'Theo dõi xử lý tình huống hư hỏng khẩn cấp',
      },
    ],
  },
  {
    id: 'approval',
    title: 'Thẩm duyệt & Nghiệm thu',
    iconId: 'proposals',
    items: [
      {
        id: 'sup-proposals',
        label: 'Phê duyệt gói',
        path: '/sup/proposals',
        matchPrefixes: ['/sup/proposals', '/sup/work-packages', '/sup/repair-batches', '/sup/approvals'],
        iconId: 'proposals',
        keywords: ['phe duyet', 'goi sua chua', 'tu choi', 'api-142'],
        description: 'Thẩm duyệt, phê duyệt hoặc trả về gói sửa chữa',
      },
      {
        id: 'sup-acceptance',
        label: 'Nghiệm thu đóng đợt',
        path: '/sup/acceptance',
        matchPrefixes: ['/sup/acceptance', '/sup/evidence-closeout', '/sup/field-acceptance', '/sup/signoff'],
        iconId: 'acceptance',
        keywords: ['nghiem thu', 'dong dot', 'ky xac nhan'],
        description: 'Kiểm tra minh chứng hoàn thành & ký đóng đợt',
      },
      {
        id: 'sup-field-tasks',
        label: 'Nghiệm thu hiện trường',
        path: '/sup/field-tasks',
        iconId: 'fieldTasks',
        keywords: ['hien truong', 'kiem tra', 'do dac'],
        description: 'Đối chiếu số liệu đo đạc thực địa khi nghiệm thu',
      },
      {
        id: 'sup-offline',
        label: 'Thiết bị ngoại tuyến',
        path: '/sup/offline',
        matchPrefixes: ['/sup/offline', '/sup/conflicts', '/sup/conflict-center'],
        iconId: 'offline',
        keywords: ['offline', 'dong bo', 'xung dot'],
        description: 'Giám sát xung đột đồng bộ dữ liệu thực địa',
      },
    ],
  },
  {
    id: 'reports',
    title: 'Báo cáo & Quản trị',
    iconId: 'reports',
    items: [
      {
        id: 'sup-risk',
        label: 'Báo cáo KPI & Rủi ro',
        path: '/sup/risk-analytics',
        matchPrefixes: ['/sup/risk-analytics', '/sup/reports'],
        iconId: 'reports',
        keywords: ['rui ro', 'kpi', 'bao cao', 'sla'],
        description: 'Phân tích điểm nóng hư hỏng & chỉ số bảo hành',
      },
      {
        id: 'sup-audit',
        label: 'Tiến trình dự án',
        path: '/sup/project-timeline',
        matchPrefixes: ['/sup/project-timeline', '/sup/audit-trail', '/sup/rpt-10'],
        iconId: 'audit',
        keywords: ['tien trinh', 'timeline', 'du an', 'audit', 'rpt-10'],
        description: 'Theo dõi 7 mốc tiến trình dự án, đợt bay Drone, sửa chữa & nghiệm thu',
      },
      {
        id: 'sup-personnel',
        label: 'Nhân sự & Phân quyền',
        path: '/sup/personnel',
        matchPrefixes: ['/sup/personnel', '/sup/team'],
        iconId: 'personnel',
        keywords: ['nhan su', 'phan quyen', 'vai tro'],
        description: 'Quản lý danh sách nhân sự & quyền truy cập',
      },
      {
        id: 'sup-drones',
        label: 'Quản lý thiết bị Drone',
        path: '/sup/drones',
        iconId: 'drones',
        keywords: ['drone', 'thiet bi', 'uav', 'registry'],
        description: 'Danh bạ thiết bị bay, kiểm định & bảo dưỡng UAV',
      },
      {
        id: 'sup-system-control',
        label: 'Cấu hình hệ thống',
        path: '/sup/system-control',
        matchPrefixes: ['/sup/system-control', '/sup/admin', '/sup/retention', '/sup/wf-12', '/sup/legal-hold'],
        iconId: 'retention',
        keywords: ['cau hinh', 'quan tri', 'luu tru', 'wf-12'],
        description: 'Cấu hình ngưỡng quy trình & lưu trữ hồ sơ',
      },
      {
        id: 'sup-notifications',
        label: 'Thông báo',
        path: '/sup/notifications',
        iconId: 'notifications',
        keywords: ['thong bao', 'ban giao', 'nhac viec'],
        description: 'Thông báo yêu cầu thẩm duyệt & đóng đợt',
      },
      {
        id: 'sup-profile',
        label: 'Hồ sơ cá nhân',
        path: '/sup/profile',
        iconId: 'profile',
        keywords: ['ho so', 'tai khoan', 'ca nhan'],
        description: 'Thông tin tài khoản Kỹ sư Giám sát',
      },
    ],
  },
]

/**
 * Single Source of Truth route registry aligned 1:1 with src/App.tsx.
 * Every ancestor breadcrumb resolves to a real, authorized, clickable route (no non-routable Sidebar group labels).
 */
export const PM_ROUTE_REGISTRY: RouteRegistryNode[] = [
  {
    id: 'pm-dashboard',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/dashboard',
    aliases: ['/pm'],
    parentId: null,
    label: 'Tổng quan',
    sidebarItemId: 'dashboard',
    navGroupId: 'dashboard',
    permission: 'PM_ONLY',
  },
  // Projects & Alignment
  {
    id: 'pm-projects',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/projects',
    parentId: 'pm-dashboard',
    label: 'Danh mục dự án',
    sidebarItemId: 'pm-projects',
    navGroupId: 'dashboard',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-project-detail',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/projects/:id',
    parentId: 'pm-projects',
    label: 'Chi tiết dự án',
    sidebarItemId: 'pm-projects',
    navGroupId: 'dashboard',
    permission: 'PM_OR_SUPERVISOR',
    dynamicSlot: 'project',
    buildPath: ({ id }) => `/pm/projects/${encodeURIComponent(id)}`,
  },
  {
    id: 'pm-project-alignment',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/projects/:id/alignment',
    parentId: 'pm-project-detail',
    label: 'Tim tuyến & Phân đoạn',
    sidebarItemId: 'pm-alignment',
    navGroupId: 'pm-alignment',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
    buildPath: ({ id }) => `/pm/projects/${encodeURIComponent(id)}/alignment`,
  },
  {
    id: 'pm-alignment',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/alignment',
    parentId: 'pm-dashboard',
    label: 'Tim tuyến & Phân đoạn',
    sidebarItemId: 'pm-alignment',
    navGroupId: 'pm-alignment',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
  },
  // Surveys, AI Inbox, Defect Verify, Fast Track
  {
    id: 'pm-surveys',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/surveys',
    parentId: 'pm-dashboard',
    label: 'Đợt bay Drone',
    sidebarItemId: 'pm-surveys',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-survey-create',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/surveys/create',
    parentId: 'pm-surveys',
    label: 'Tạo đợt bay khảo sát',
    sidebarItemId: 'pm-surveys',
    navGroupId: 'surveys',
    permission: 'PM_ONLY',
  },
  {
    id: 'pm-survey-detail',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/surveys/:id',
    parentId: 'pm-surveys',
    label: 'Chi tiết đợt bay',
    sidebarItemId: 'pm-surveys',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
    dynamicSlot: 'survey',
    buildPath: ({ id }) => `/pm/surveys/${encodeURIComponent(id)}`,
  },
  {
    id: 'pm-survey-review',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/surveys/:id/review',
    parentId: 'pm-surveys',
    label: 'Kiểm duyệt khảo sát',
    sidebarItemId: 'pm-surveys',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
    dynamicSlot: 'survey',
    buildPath: ({ id }) => `/pm/surveys/${encodeURIComponent(id)}/review`,
  },
  {
    id: 'pm-drone-mission',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/drone-mission',
    parentId: 'pm-surveys',
    label: 'Nhiệm vụ bay Drone',
    sidebarItemId: 'pm-surveys',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
  },
  {
    id: 'pm-drone-mission-detail',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/drone-mission/:id',
    parentId: 'pm-surveys',
    label: 'Nhiệm vụ bay Drone',
    sidebarItemId: 'pm-surveys',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
    dynamicSlot: 'survey',
    buildPath: ({ id }) => `/pm/drone-mission/${encodeURIComponent(id)}`,
  },
  {
    id: 'pm-ai-inbox',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/ai-inbox',
    parentId: 'pm-dashboard',
    label: 'Hộp thư tiếp nhận lỗi',
    sidebarItemId: 'pm-ai-inbox',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
  },
  {
    id: 'pm-defect-stock',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/defect-stock',
    parentId: 'pm-dashboard',
    label: 'Kho lỗi',
    sidebarItemId: 'pm-defect-stock',
    navGroupId: 'surveys',
    permission: 'PM_ONLY',
  },
  {
    id: 'pm-defect-stock-detail',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/defect-stock/:id',
    parentId: 'pm-defect-stock',
    label: 'Hồ sơ khiếm khuyết',
    sidebarItemId: 'pm-defect-stock',
    navGroupId: 'surveys',
    permission: 'PM_ONLY',
    dynamicSlot: 'defect',
    buildPath: ({ id }) => `/pm/defect-stock/${encodeURIComponent(id)}`,
  },
  {
    id: 'pm-ai-inbox-defect',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/ai-inbox/defects/:id',
    parentId: 'pm-ai-inbox',
    label: 'Hồ sơ khiếm khuyết',
    sidebarItemId: 'pm-ai-inbox',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
    dynamicSlot: 'defect',
    buildPath: ({ id }) => `/pm/ai-inbox/defects/${encodeURIComponent(id)}`,
  },
  {
    id: 'pm-defect-verify',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/defects/:id/verify',
    aliases: ['/pm/defects/:id/verify-a', '/pm/defects/:id/verify-b'],
    parentId: 'pm-surveys',
    label: 'Thẩm định hư hỏng',
    sidebarItemId: 'pm-surveys',
    navGroupId: 'surveys',
    permission: 'PM_ONLY',
    isFullBleed: true,
    dynamicSlot: 'defect',
    buildPath: ({ id }) => `/pm/defects/${encodeURIComponent(id)}/verify`,
  },
  {
    id: 'pm-fast-track',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/fast-track',
    aliases: ['/pm/dispatch'],
    parentId: 'pm-dashboard',
    label: 'Điều phối nhanh',
    sidebarItemId: 'pm-fast-track',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
  },
  // Construction, Proposals, Acceptance, Field Tasks, Offline
  {
    id: 'pm-proposals',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/proposals',
    aliases: ['/pm/work-packages', '/pm/repair-batches'],
    parentId: 'pm-dashboard',
    label: 'Gói sửa chữa',
    sidebarItemId: 'pm-proposals',
    navGroupId: 'construction',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-proposal-detail',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/proposals/:id',
    aliases: ['/pm/work-packages/:id', '/pm/repair-batches/:id'],
    parentId: 'pm-proposals',
    label: 'Chi tiết gói sửa chữa',
    sidebarItemId: 'pm-proposals',
    navGroupId: 'construction',
    permission: 'PM_OR_SUPERVISOR',
    dynamicSlot: 'proposal',
    buildPath: ({ id }) => `/pm/proposals/${encodeURIComponent(id)}`,
  },
  {
    id: 'pm-assign-crew',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/repair-batches/assign',
    parentId: 'pm-proposals',
    label: 'Phân công tổ đội',
    sidebarItemId: 'pm-proposals',
    navGroupId: 'construction',
    permission: 'PM_ONLY',
  },
  {
    id: 'pm-acceptance',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/acceptance',
    parentId: 'pm-dashboard',
    label: 'Nghiệm thu',
    sidebarItemId: 'pm-acceptance',
    navGroupId: 'construction',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-acceptance-detail',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/acceptance/:batchId',
    parentId: 'pm-acceptance',
    label: 'Chi tiết nghiệm thu đợt',
    sidebarItemId: 'pm-acceptance',
    navGroupId: 'construction',
    permission: 'PM_OR_SUPERVISOR',
    dynamicSlot: 'acceptance',
    buildPath: ({ batchId }) => `/pm/acceptance/${encodeURIComponent(batchId)}`,
  },
  {
    id: 'pm-evidence-closeout',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/evidence-closeout',
    aliases: ['/pm/work-orders/confirm'],
    parentId: 'pm-acceptance',
    label: 'Hồ sơ minh chứng & đóng đợt',
    sidebarItemId: 'pm-acceptance',
    navGroupId: 'construction',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
  },
  {
    id: 'pm-evidence-closeout-detail',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/evidence-closeout/:id',
    aliases: ['/pm/work-orders/:id/confirm'],
    parentId: 'pm-acceptance',
    label: 'Hồ sơ minh chứng & đóng đợt',
    sidebarItemId: 'pm-acceptance',
    navGroupId: 'construction',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
    dynamicSlot: 'acceptance',
    buildPath: ({ id }) => `/pm/evidence-closeout/${encodeURIComponent(id)}`,
  },
  {
    id: 'pm-field-tasks',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/field-tasks',
    parentId: 'pm-dashboard',
    label: 'Đo đạc hiện trường',
    sidebarItemId: 'pm-field-tasks',
    navGroupId: 'construction',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-offline',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/offline',
    parentId: 'pm-dashboard',
    label: 'Thiết bị ngoại tuyến',
    sidebarItemId: 'pm-offline',
    navGroupId: 'construction',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-conflict-center',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/conflict-center',
    parentId: 'pm-offline',
    label: 'Kết quả đồng bộ & Xung đột',
    sidebarItemId: 'pm-offline',
    navGroupId: 'construction',
    permission: 'PM_OR_SUPERVISOR',
  },
  // Reports, Governance & Account
  {
    id: 'pm-reports',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/reports',
    parentId: 'pm-dashboard',
    label: 'Báo cáo KPI',
    sidebarItemId: 'pm-reports',
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-risk-analytics',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/risk-analytics',
    parentId: 'pm-reports',
    label: 'Báo cáo KPI & Hồ sơ',
    sidebarItemId: 'pm-reports',
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-research',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/research-validation',
    parentId: 'pm-dashboard',
    label: 'Thực nghiệm AI',
    sidebarItemId: null,
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-research-rpt09',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/rpt-09',
    parentId: 'pm-research',
    label: 'Đối soát mô hình (RPT-09)',
    sidebarItemId: null,
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-audit',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/project-timeline',
    aliases: ['/pm/audit-trail', '/pm/rpt-10'],
    parentId: 'pm-dashboard',
    label: 'Tiến trình dự án',
    sidebarItemId: 'pm-audit',
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-retention',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/retention',
    aliases: ['/pm/system-control', '/pm/wf-12', '/pm/legal-hold'],
    parentId: 'pm-dashboard',
    label: 'Lưu trữ hồ sơ',
    sidebarItemId: 'pm-retention',
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-personnel',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/personnel',
    aliases: ['/pm/team'],
    parentId: 'pm-dashboard',
    label: 'Nhân sự dự án',
    sidebarItemId: 'pm-personnel',
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-notifications',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/notifications',
    parentId: 'pm-dashboard',
    label: 'Thông báo',
    sidebarItemId: 'pm-notifications',
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'pm-profile',
    role: 'PROJECT_MANAGER',
    pattern: '/pm/profile',
    parentId: 'pm-dashboard',
    label: 'Hồ sơ cá nhân',
    sidebarItemId: 'pm-profile',
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
]

export const SUP_ROUTE_REGISTRY: RouteRegistryNode[] = [
  {
    id: 'sup-dashboard',
    role: 'SUPERVISOR',
    pattern: '/sup/dashboard',
    aliases: ['/sup'],
    parentId: null,
    label: 'Tổng quan',
    sidebarItemId: 'dashboard',
    navGroupId: 'dashboard',
    permission: 'SUPERVISOR_ONLY',
  },
  // Projects & Alignment
  {
    id: 'sup-projects',
    role: 'SUPERVISOR',
    pattern: '/sup/projects',
    parentId: 'sup-dashboard',
    label: 'Danh mục dự án',
    sidebarItemId: 'sup-projects',
    navGroupId: 'dashboard',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'sup-project-detail',
    role: 'SUPERVISOR',
    pattern: '/sup/projects/:id',
    parentId: 'sup-projects',
    label: 'Chi tiết dự án',
    sidebarItemId: 'sup-projects',
    navGroupId: 'dashboard',
    permission: 'PM_OR_SUPERVISOR',
    dynamicSlot: 'project',
    buildPath: ({ id }) => `/sup/projects/${encodeURIComponent(id)}`,
  },
  {
    id: 'sup-project-alignment',
    role: 'SUPERVISOR',
    pattern: '/sup/projects/:id/alignment',
    parentId: 'sup-project-detail',
    label: 'Thẩm duyệt tim tuyến',
    sidebarItemId: 'sup-alignment',
    navGroupId: 'sup-alignment',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
    buildPath: ({ id }) => `/sup/projects/${encodeURIComponent(id)}/alignment`,
  },
  {
    id: 'sup-alignment',
    role: 'SUPERVISOR',
    pattern: '/sup/alignment',
    parentId: 'sup-dashboard',
    label: 'Thẩm duyệt tim tuyến',
    sidebarItemId: 'sup-alignment',
    navGroupId: 'sup-alignment',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
  },
  // Surveys, Cases, Fast Track
  {
    id: 'sup-cases',
    role: 'SUPERVISOR',
    pattern: '/sup/cases',
    aliases: ['/sup/ai-inbox'],
    parentId: 'sup-dashboard',
    label: 'Tiếp nhận phản ánh',
    sidebarItemId: 'sup-cases',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
  },
  {
    id: 'sup-ai-inbox-defect',
    role: 'SUPERVISOR',
    pattern: '/sup/ai-inbox/defects/:id',
    parentId: 'sup-cases',
    label: 'Hồ sơ khiếm khuyết',
    sidebarItemId: 'sup-cases',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
    dynamicSlot: 'defect',
    buildPath: ({ id }) => `/sup/ai-inbox/defects/${encodeURIComponent(id)}`,
  },
  {
    id: 'sup-surveys',
    role: 'SUPERVISOR',
    pattern: '/sup/surveys',
    parentId: 'sup-dashboard',
    label: 'Giám sát Drone',
    sidebarItemId: 'sup-surveys',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'sup-survey-detail',
    role: 'SUPERVISOR',
    pattern: '/sup/surveys/:id',
    parentId: 'sup-surveys',
    label: 'Chi tiết đợt bay',
    sidebarItemId: 'sup-surveys',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
    dynamicSlot: 'survey',
    buildPath: ({ id }) => `/sup/surveys/${encodeURIComponent(id)}`,
  },
  {
    id: 'sup-survey-review',
    role: 'SUPERVISOR',
    pattern: '/sup/surveys/:id/review',
    parentId: 'sup-surveys',
    label: 'Kiểm duyệt khảo sát',
    sidebarItemId: 'sup-surveys',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
    dynamicSlot: 'survey',
    buildPath: ({ id }) => `/sup/surveys/${encodeURIComponent(id)}/review`,
  },
  {
    id: 'sup-drone-mission',
    role: 'SUPERVISOR',
    pattern: '/sup/drone-mission',
    parentId: 'sup-surveys',
    label: 'Nhiệm vụ bay Drone',
    sidebarItemId: 'sup-surveys',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
  },
  {
    id: 'sup-drone-mission-detail',
    role: 'SUPERVISOR',
    pattern: '/sup/drone-mission/:id',
    parentId: 'sup-surveys',
    label: 'Nhiệm vụ bay Drone',
    sidebarItemId: 'sup-surveys',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
    isFullBleed: true,
    dynamicSlot: 'survey',
    buildPath: ({ id }) => `/sup/drone-mission/${encodeURIComponent(id)}`,
  },
  {
    id: 'sup-fast-track',
    role: 'SUPERVISOR',
    pattern: '/sup/fast-track',
    aliases: ['/sup/dispatch'],
    parentId: 'sup-dashboard',
    label: 'Xử lý cấp bách',
    sidebarItemId: 'sup-fast-track',
    navGroupId: 'surveys',
    permission: 'PM_OR_SUPERVISOR',
  },
  // Approvals, Acceptance, Field Tasks, Offline
  {
    id: 'sup-proposals',
    role: 'SUPERVISOR',
    pattern: '/sup/proposals',
    aliases: ['/sup/work-packages', '/sup/repair-batches'],
    parentId: 'sup-dashboard',
    label: 'Phê duyệt gói',
    sidebarItemId: 'sup-proposals',
    navGroupId: 'approval',
    permission: 'SUPERVISOR_APPROVAL',
  },
  {
    id: 'sup-proposal-detail',
    role: 'SUPERVISOR',
    pattern: '/sup/proposals/:id',
    aliases: ['/sup/work-packages/:id', '/sup/approvals/:id'],
    parentId: 'sup-proposals',
    label: 'Thẩm duyệt gói sửa chữa',
    sidebarItemId: 'sup-proposals',
    navGroupId: 'approval',
    permission: 'SUPERVISOR_APPROVAL',
    dynamicSlot: 'proposal',
    buildPath: ({ id }) => `/sup/proposals/${encodeURIComponent(id)}`,
  },
  {
    id: 'sup-acceptance',
    role: 'SUPERVISOR',
    pattern: '/sup/acceptance',
    parentId: 'sup-dashboard',
    label: 'Nghiệm thu đóng đợt',
    sidebarItemId: 'sup-acceptance',
    navGroupId: 'approval',
    permission: 'SUPERVISOR_APPROVAL',
  },
  {
    id: 'sup-acceptance-detail',
    role: 'SUPERVISOR',
    pattern: '/sup/acceptance/:batchId',
    parentId: 'sup-acceptance',
    label: 'Chi tiết nghiệm thu đợt',
    sidebarItemId: 'sup-acceptance',
    navGroupId: 'approval',
    permission: 'SUPERVISOR_APPROVAL',
    dynamicSlot: 'acceptance',
    buildPath: ({ batchId }) => `/sup/acceptance/${encodeURIComponent(batchId)}`,
  },
  {
    id: 'sup-evidence-closeout',
    role: 'SUPERVISOR',
    pattern: '/sup/evidence-closeout',
    parentId: 'sup-acceptance',
    label: 'Hồ sơ minh chứng & đóng đợt',
    sidebarItemId: 'sup-acceptance',
    navGroupId: 'approval',
    permission: 'SUPERVISOR_APPROVAL',
    isFullBleed: true,
  },
  {
    id: 'sup-evidence-closeout-detail',
    role: 'SUPERVISOR',
    pattern: '/sup/evidence-closeout/:id',
    parentId: 'sup-acceptance',
    label: 'Hồ sơ minh chứng & đóng đợt',
    sidebarItemId: 'sup-acceptance',
    navGroupId: 'approval',
    permission: 'SUPERVISOR_APPROVAL',
    isFullBleed: true,
    dynamicSlot: 'acceptance',
    buildPath: ({ id }) => `/sup/evidence-closeout/${encodeURIComponent(id)}`,
  },
  {
    id: 'sup-field-tasks',
    role: 'SUPERVISOR',
    pattern: '/sup/field-tasks',
    parentId: 'sup-dashboard',
    label: 'Nghiệm thu hiện trường',
    sidebarItemId: 'sup-field-tasks',
    navGroupId: 'approval',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'sup-offline',
    role: 'SUPERVISOR',
    pattern: '/sup/offline',
    parentId: 'sup-dashboard',
    label: 'Thiết bị ngoại tuyến',
    sidebarItemId: 'sup-offline',
    navGroupId: 'approval',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'sup-conflict-center',
    role: 'SUPERVISOR',
    pattern: '/sup/conflict-center',
    parentId: 'sup-offline',
    label: 'Kết quả đồng bộ & Xung đột',
    sidebarItemId: 'sup-offline',
    navGroupId: 'approval',
    permission: 'PM_OR_SUPERVISOR',
  },
  // Reports, Governance & Account
  {
    id: 'sup-risk',
    role: 'SUPERVISOR',
    pattern: '/sup/risk-analytics',
    parentId: 'sup-dashboard',
    label: 'Báo cáo KPI & Rủi ro',
    sidebarItemId: 'sup-risk',
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'sup-reports',
    role: 'SUPERVISOR',
    pattern: '/sup/reports',
    parentId: 'sup-risk',
    label: 'Báo cáo KPI & Hồ sơ',
    sidebarItemId: 'sup-risk',
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'sup-research',
    role: 'SUPERVISOR',
    pattern: '/sup/research-validation',
    parentId: 'sup-dashboard',
    label: 'Kiểm định mô hình',
    sidebarItemId: null,
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'sup-research-rpt09',
    role: 'SUPERVISOR',
    pattern: '/sup/rpt-09',
    parentId: 'sup-research',
    label: 'Đối soát mô hình (RPT-09)',
    sidebarItemId: null,
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'sup-audit',
    role: 'SUPERVISOR',
    pattern: '/sup/project-timeline',
    aliases: ['/sup/audit-trail', '/sup/rpt-10'],
    parentId: 'sup-dashboard',
    label: 'Tiến trình dự án',
    sidebarItemId: 'sup-audit',
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'sup-personnel',
    role: 'SUPERVISOR',
    pattern: '/sup/personnel',
    aliases: ['/sup/team'],
    parentId: 'sup-dashboard',
    label: 'Nhân sự & Phân quyền',
    sidebarItemId: 'sup-personnel',
    navGroupId: 'reports',
    permission: 'SUPERVISOR_ONLY',
  },
  {
    id: 'sup-drones',
    role: 'SUPERVISOR',
    pattern: '/sup/drones',
    parentId: 'sup-dashboard',
    label: 'Quản lý thiết bị Drone',
    sidebarItemId: 'sup-drones',
    navGroupId: 'reports',
    permission: 'SUPERVISOR_ONLY',
  },
  {
    id: 'sup-system-control',
    role: 'SUPERVISOR',
    pattern: '/sup/system-control',
    aliases: ['/sup/admin', '/sup/retention', '/sup/wf-12', '/sup/legal-hold'],
    parentId: 'sup-dashboard',
    label: 'Cấu hình hệ thống',
    sidebarItemId: 'sup-system-control',
    navGroupId: 'reports',
    permission: 'SUPERVISOR_ONLY',
  },
  {
    id: 'sup-notifications',
    role: 'SUPERVISOR',
    pattern: '/sup/notifications',
    parentId: 'sup-dashboard',
    label: 'Thông báo',
    sidebarItemId: 'sup-notifications',
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
  {
    id: 'sup-profile',
    role: 'SUPERVISOR',
    pattern: '/sup/profile',
    parentId: 'sup-dashboard',
    label: 'Hồ sơ cá nhân',
    sidebarItemId: 'sup-profile',
    navGroupId: 'reports',
    permission: 'PM_OR_SUPERVISOR',
  },
]

export const ROUTE_REGISTRY: RouteRegistryNode[] = [...PM_ROUTE_REGISTRY, ...SUP_ROUTE_REGISTRY]

const ROUTE_NODE_BY_ID = new Map<string, RouteRegistryNode>(
  ROUTE_REGISTRY.map((node) => [node.id, node]),
)

interface CompiledPattern {
  node: RouteRegistryNode
  segments: string[]
  score: number
}

function normalizePathname(rawPathname: string): string {
  const withoutHash = rawPathname.split('#')[0]
  const withoutQuery = withoutHash.split('?')[0]
  if (!withoutQuery || withoutQuery === '/') return '/'
  return withoutQuery.replace(/\/+$/, '') || '/'
}

function splitPath(pathname: string): string[] {
  return normalizePathname(pathname).split('/').filter(Boolean)
}

function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

function compileRegistryPatterns(nodes: RouteRegistryNode[]): CompiledPattern[] {
  const compiled: CompiledPattern[] = []
  for (const node of nodes) {
    const patterns = [node.pattern, ...(node.aliases ?? [])]
    for (const pat of patterns) {
      const segments = splitPath(pat)
      const staticCount = segments.filter((s) => !s.startsWith(':')).length
      // Higher static segment count always beats parameterized patterns (e.g. /surveys/create > /surveys/:id)
      const score = staticCount * 100 + segments.length
      compiled.push({ node, segments, score })
    }
  }
  compiled.sort((a, b) => b.score - a.score)
  return compiled
}

const COMPILED_BY_ROLE: Record<NavRoleCode, CompiledPattern[]> = {
  PROJECT_MANAGER: compileRegistryPatterns(PM_ROUTE_REGISTRY),
  SUPERVISOR: compileRegistryPatterns(SUP_ROUTE_REGISTRY),
}

export interface RouteMatchResult {
  node: RouteRegistryNode
  params: Record<string, string>
}

export function matchRouteNode(
  pathname: string,
  role?: NavRoleCode,
): RouteMatchResult | null {
  const segments = splitPath(pathname)
  const targetRole: NavRoleCode =
    role ?? (segments[0]?.toLowerCase() === 'sup' ? 'SUPERVISOR' : 'PROJECT_MANAGER')

  for (const candidate of COMPILED_BY_ROLE[targetRole]) {
    if (candidate.segments.length !== segments.length) continue
    const params: Record<string, string> = {}
    let matched = true
    for (let i = 0; i < segments.length; i++) {
      const expected = candidate.segments[i]
      const actual = segments[i]
      if (expected.startsWith(':')) {
        if (!actual) {
          matched = false
          break
        }
        params[expected.slice(1)] = safeDecodeSegment(actual)
      } else if (expected.toLowerCase() !== actual.toLowerCase()) {
        matched = false
        break
      }
    }
    if (matched) {
      return { node: candidate.node, params }
    }
  }
  return null
}

export function getNavGroupsData(role: string | undefined): NavGroupCore[] {
  if (role === 'SUPERVISOR') return SUP_NAV_GROUPS
  if (role === 'PROJECT_MANAGER') return PM_NAV_GROUPS
  return []
}

export function getRouteRegistryForRole(role: string | undefined): RouteRegistryNode[] {
  if (role === 'SUPERVISOR') return SUP_ROUTE_REGISTRY
  if (role === 'PROJECT_MANAGER') return PM_ROUTE_REGISTRY
  return []
}

export function isDirectPathActive(pathname: string, directPath: string): boolean {
  const normalized = normalizePathname(pathname)
  const target = normalizePathname(directPath)
  return normalized === target || normalized.startsWith(`${target}/`)
}

export function isSubItemActive(
  pathname: string,
  item: Pick<NavSubItemCore, 'path' | 'matchPrefixes'> & { id?: string },
): boolean {
  const normalized = normalizePathname(pathname)
  if (item.id) {
    const match = matchRouteNode(normalized)
    if (match) {
      return match.node.sidebarItemId === item.id
    }
  }
  if (item.path.endsWith('/projects') && /^\/(pm|sup)\/projects\/[^/]+\/alignment(\/|$)/i.test(normalized)) {
    return false
  }
  if (item.path.endsWith('/alignment') && /^\/(pm|sup)\/projects\/[^/]+\/alignment(\/|$)/i.test(normalized)) {
    return true
  }
  if (normalized === item.path || normalized.startsWith(`${item.path}/`)) return true
  if (item.matchPrefixes?.some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`))) {
    return true
  }
  return false
}

export function isFullBleedWorkspace(pathname: string): boolean {
  const match = matchRouteNode(pathname)
  if (match) return Boolean(match.node.isFullBleed)
  const normalized = normalizePathname(pathname)
  return (
    /^\/(pm|sup)\/alignment(\/|$)/i.test(normalized) ||
    /^\/(pm|sup)\/projects\/[^/]+\/alignment(\/|$)/i.test(normalized) ||
    /^\/(pm|sup)\/drone-mission(\/|$)/i.test(normalized) ||
    /^\/(pm|sup)\/ai-inbox(\/|$)/i.test(normalized) ||
    /^\/(pm|sup)\/cases(\/|$)/i.test(normalized) ||
    /^\/(pm|sup)\/defects\/[^/]+\/verify/i.test(normalized) ||
    /^\/(pm|sup)\/surveys\/[^/]+(\/review)?$/i.test(normalized) ||
    /^\/(pm|sup)\/evidence-closeout(\/|$)/i.test(normalized)
  )
}

function buildAncestorChain(leaf: RouteRegistryNode): RouteRegistryNode[] {
  const chain: RouteRegistryNode[] = []
  const visited = new Set<string>()
  let cursor: RouteRegistryNode | undefined = leaf
  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id)
    chain.push(cursor)
    cursor = cursor.parentId ? ROUTE_NODE_BY_ID.get(cursor.parentId) : undefined
  }
  chain.reverse()
  return chain
}

function findGroupTitle(role: NavRoleCode, navGroupId: string | null): string {
  if (!navGroupId || navGroupId === 'dashboard') return 'Điều hành'
  const groups = getNavGroupsData(role)
  return groups.find((g) => g.id === navGroupId)?.title ?? 'Điều hành'
}

export function resolveRouteMeta(
  pathname: string,
  role?: string,
  options?: ResolveRouteOptions,
): RouteMeta {
  const normalized = normalizePathname(pathname)
  const inferredRole: NavRoleCode =
    role === 'SUPERVISOR'
      ? 'SUPERVISOR'
      : role === 'PROJECT_MANAGER'
        ? 'PROJECT_MANAGER'
        : normalized.toLowerCase().startsWith('/sup')
          ? 'SUPERVISOR'
          : 'PROJECT_MANAGER'

  const basePath: '/pm' | '/sup' = inferredRole === 'SUPERVISOR' ? '/sup' : '/pm'
  const dashboardPath = ROLE_DASHBOARD_PATH[inferredRole]
  const workspaceLabel =
    inferredRole === 'SUPERVISOR' ? 'Kỹ sư Giám sát · SUP' : 'Chỉ huy trưởng · PM'

  const match = matchRouteNode(normalized, inferredRole)

  if (!match) {
    return {
      routeId: `${basePath.slice(1)}-unknown`,
      workspaceLabel,
      groupTitle: 'Điều hành',
      pageTitle: 'Tổng quan',
      basePath,
      dashboardPath,
      sidebarItemId: null,
      navGroupId: null,
      allowedRoles: [inferredRole],
      permission: inferredRole === 'SUPERVISOR' ? 'SUPERVISOR_ONLY' : 'PM_ONLY',
      params: {},
      breadcrumbs: [
        {
          id: `${basePath.slice(1)}-dashboard`,
          label: 'Tổng quan',
          href: dashboardPath,
          isHome: true,
          isCurrent: false,
        },
      ],
      isFullBleed: isFullBleedWorkspace(normalized),
    }
  }

  const { node, params } = match
  const chain = buildAncestorChain(node)
  const dynamicLabels = options?.dynamicLabels

  const breadcrumbs: BreadcrumbCore[] = chain.map((item, idx) => {
    const isHome = item.parentId === null
    const isCurrent = idx === chain.length - 1
    const dynamicSlotLabel = item.dynamicSlot ? dynamicLabels?.[item.dynamicSlot]?.trim() : undefined
    const resolvedLabel =
      isCurrent && options?.currentLabel?.trim()
        ? options.currentLabel.trim()
        : dynamicSlotLabel || item.label
    const href = isCurrent
      ? undefined
      : item.buildPath
        ? item.buildPath(params)
        : item.pattern

    return {
      id: item.id,
      label: resolvedLabel,
      ...(href ? { href } : {}),
      isHome,
      isCurrent,
      ...(item.dynamicSlot ? { dynamicSlot: item.dynamicSlot } : {}),
    }
  })

  const currentCrumb = breadcrumbs[breadcrumbs.length - 1]
  return {
    routeId: node.id,
    workspaceLabel,
    groupTitle: findGroupTitle(inferredRole, node.navGroupId),
    pageTitle: currentCrumb?.label ?? node.label,
    basePath,
    dashboardPath,
    sidebarItemId: node.sidebarItemId,
    navGroupId: node.navGroupId,
    allowedRoles: [inferredRole],
    permission: node.permission,
    params,
    breadcrumbs,
    isFullBleed: Boolean(node.isFullBleed),
  }
}

const UTILITY_COMMANDS: CommandSpecCore[] = [
  {
    id: 'cmd-toggle-theme',
    label: 'Đổi giao diện Sáng / Tối',
    description: 'Chuyển đổi nhanh giữa Mineral Stone Light và Obsidian Dark',
    group: 'Tiện ích hệ thống',
    iconId: 'theme',
    action: 'toggle-theme',
    keywords: ['theme', 'sang', 'toi', 'dark', 'light', 'giao dien'],
    roles: 'ALL',
  },
  {
    id: 'cmd-toggle-sidebar',
    label: 'Thu gọn / Mở rộng thanh điều hướng',
    description: 'Chuyển thanh bên giữa chế độ đầy đủ và thanh biểu tượng',
    group: 'Tiện ích hệ thống',
    iconId: 'sidebar',
    action: 'toggle-sidebar',
    keywords: ['sidebar', 'menu', 'thu gon', 'mo rong'],
    shortcut: 'Ctrl+B',
    roles: 'ALL',
  },
]

export function getAuthorizedCommandsData(role: string | undefined): CommandSpecCore[] {
  const navGroups = getNavGroupsData(role)
  if (!navGroups.length) {
    return [...UTILITY_COMMANDS]
  }

  const targetRole: NavRoleCode = role === 'SUPERVISOR' ? 'SUPERVISOR' : 'PROJECT_MANAGER'
  const routeCommands: CommandSpecCore[] = []

  for (const group of navGroups) {
    if (group.directPath) {
      routeCommands.push({
        id: `cmd-${group.id}`,
        label: group.title,
        description: group.description ?? group.title,
        group: 'Điều hướng nhanh',
        iconId: group.iconId,
        path: group.directPath,
        keywords: group.keywords ?? [group.title.toLowerCase()],
        roles: [targetRole],
      })
      continue
    }

    for (const item of group.items ?? []) {
      routeCommands.push({
        id: item.id === 'dashboard' ? `cmd-${targetRole.toLowerCase()}-dashboard` : `cmd-${item.id}`,
        label: item.label,
        description: item.description ?? group.title,
        group: group.title,
        iconId: item.iconId,
        path: item.path,
        keywords: item.keywords ?? [item.label.toLowerCase()],
        roles: [targetRole],
      })
    }
  }

  if (targetRole === 'PROJECT_MANAGER') {
    routeCommands.push({
      id: 'cmd-pm-create-survey',
      label: 'Tạo đợt bay khảo sát mới',
      description: 'Lập kế hoạch khảo sát Drone cho đoạn tuyến bảo hành',
      group: 'Tác vụ Chỉ huy trưởng',
      iconId: 'surveys',
      path: '/pm/surveys/create',
      keywords: ['tao dot bay', 'survey', 'khao sat moi'],
      roles: ['PROJECT_MANAGER'],
    })
  }

  return [...routeCommands, ...UTILITY_COMMANDS]
}
