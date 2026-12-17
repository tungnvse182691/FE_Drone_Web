/**
 * Pure navigation metadata, route resolution, and RBAC Command Palette definitions.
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
  items?: NavSubItemCore[]
}

export interface BreadcrumbCore {
  label: string
  href?: string
}

export interface RouteMeta {
  workspaceLabel: string
  groupTitle: string
  pageTitle: string
  basePath: '/pm' | '/sup'
  breadcrumbs: BreadcrumbCore[]
  isFullBleed: boolean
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

export const PM_NAV_GROUPS: NavGroupCore[] = [
  {
    id: 'dashboard',
    title: 'Tổng quan',
    iconId: 'dashboard',
    directPath: '/pm/dashboard',
  },
  {
    id: 'projects',
    title: 'Dự án & tuyến',
    iconId: 'projects',
    items: [
      {
        id: 'pm-projects',
        label: 'Danh mục dự án',
        path: '/pm/projects',
        iconId: 'projects',
        keywords: ['du an', 'bao hanh', 'cong trinh'],
        description: 'Quản lý tuyến đường & hồ sơ bảo hành',
      },
      {
        id: 'pm-map',
        label: 'Bản đồ tuyến',
        path: '/pm/map',
        iconId: 'alignment',
      },
      {
        id: 'pm-alignment',
        label: 'Tim tuyến & phân đoạn',
        path: '/pm/alignment',
        matchPrefixes: ['/pm/alignment'],
        iconId: 'alignment',
        keywords: ['gis', 'ban do', 'ly trinh', 'km', 'tuyen'],
        description: 'Bản đồ tim tuyến GIS & phân đoạn lý trình',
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
        id: 'pm-policy',
        label: 'Chính sách sửa nhanh',
        path: '/pm/field-tasks?view=policy',
        iconId: 'dispatch',
        keywords: ['chinh sach', 'fast track'],
      },
    ],
  },
  {
    id: 'surveys',
    title: 'Điều phối hiện trường',
    iconId: 'surveys',
    items: [
      {
        id: 'pm-calendar',
        label: 'Lịch công việc',
        path: '/pm/dashboard#work-calendar',
        iconId: 'fieldTasks',
        keywords: ['lich', 'calendar'],
      },
      {
        id: 'pm-field-tasks',
        label: 'Phân công đội',
        path: '/pm/field-tasks',
        iconId: 'fieldTasks',
        keywords: ['do dac', 'hien truong', 'dien tich', 'm2'],
        description: 'Nhiệm vụ đo đạc khối lượng sửa chữa thực địa',
      },
      {
        id: 'pm-surveys',
        label: 'Chuyến bay',
        path: '/pm/surveys?flightMode=b6',
        matchPrefixes: ['/pm/surveys', '/pm/drone-mission'],
        iconId: 'surveys',
        keywords: ['khao sat', 'drone', 'bay', 'nhiem vu', 'ai'],
        description: 'Lịch bay Drone & thẩm định kết quả AI',
      },
      {
        id: 'pm-offline',
        label: 'Đồng bộ ngoại tuyến',
        path: '/pm/offline',
        matchPrefixes: ['/pm/offline', '/pm/conflicts', '/pm/conflict-center'],
        iconId: 'offline',
        keywords: ['offline', 'dong bo', 'xung dot'],
        description: 'Xử lý xung đột đồng bộ dữ liệu hiện trường',
      },
    ],
  },
  {
    id: 'damage',
    title: 'Xử lý hư hỏng',
    iconId: 'inbox',
    items: [
      {
        id: 'pm-ai-inbox',
        label: 'Xác minh phản ánh',
        path: '/pm/ai-inbox',
        iconId: 'inbox',
        keywords: ['ai', 'inbox', 'hu hong', 'canh bao'],
        description: 'Tiếp nhận phản ánh và xác minh hồ sơ',
      },
      {
        id: 'pm-candidates',
        label: 'Thẩm định AI',
        path: '/pm/ai-inbox?tab=ai-candidates',
        iconId: 'research',
      },
      {
        id: 'pm-fast-track',
        label: 'Kết quả hiện trường',
        path: '/pm/fast-track?view=results',
        matchPrefixes: ['/pm/fast-track', '/pm/dispatch'],
        iconId: 'dispatch',
        keywords: ['khan cap', 'fast track', 'dieu phoi'],
        description: 'Hậu kiểm kết quả hiện trường và duyệt sửa nhanh',
      },
      {
        id: 'pm-defects',
        label: 'Kho lỗi',
        path: '/pm/defects',
        iconId: 'inbox',
      },
    ],
  },
  {
    id: 'construction',
    title: 'Sửa chữa',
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
    ],
  },
  {
    id: 'reports',
    title: 'Báo cáo & hồ sơ',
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
        id: 'pm-research',
        label: 'Thực nghiệm AI',
        path: '/pm/research-validation',
        matchPrefixes: ['/pm/research-validation', '/pm/rpt-09'],
        iconId: 'research',
        keywords: ['thuc nghiem', 'kiem dinh', 'mo hinh', 'rpt-09'],
        description: 'Đánh giá độ chính xác mô hình nhận diện AI',
      },
      {
        id: 'pm-audit',
        label: 'Nhật ký hoạt động',
        path: '/pm/audit-trail',
        matchPrefixes: ['/pm/audit-trail', '/pm/rpt-10'],
        iconId: 'audit',
        keywords: ['nhat ky', 'audit', 'truy vet', 'rpt-10'],
        description: 'Nhật ký thay đổi & lịch sử thao tác hệ thống',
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
        id: 'pm-notifications',
        label: 'Thông báo bàn giao',
        path: '/pm/notifications',
        iconId: 'notifications',
        keywords: ['thong bao', 'ban giao', 'nhac viec'],
        description: 'Trung tâm thông báo bàn giao & phản hồi',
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
    directPath: '/sup/dashboard',
  },
  {
    id: 'projects',
    title: 'Dự án & tuyến',
    iconId: 'projects',
    items: [
      {
        id: 'sup-projects',
        label: 'Danh mục dự án',
        path: '/sup/projects',
        iconId: 'projects',
        keywords: ['du an', 'bao hanh', 'giam sat'],
        description: 'Danh sách dự án bảo hành thuộc quyền giám sát',
      },
      {
        id: 'sup-map',
        label: 'Bản đồ tuyến',
        path: '/sup/map',
        iconId: 'alignment',
      },
      {
        id: 'sup-alignment',
        label: 'Thẩm duyệt tim tuyến',
        path: '/sup/alignment',
        matchPrefixes: ['/sup/alignment'],
        iconId: 'alignment',
        keywords: ['gis', 'tim tuyen', 'tham duyet', 'ly trinh'],
        description: 'Kiểm tra hình học tim tuyến & phân đoạn đường',
      },
    ],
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
    title: 'Duyệt & nghiệm thu',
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
        label: 'Điều phối ngoại tuyến',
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
        id: 'sup-research',
        label: 'Kiểm định mô hình',
        path: '/sup/research-validation',
        matchPrefixes: ['/sup/research-validation', '/sup/rpt-09'],
        iconId: 'research',
        keywords: ['kiem dinh', 'mo hinh', 'ai', 'rpt-09'],
        description: 'Kiểm định độ tin cậy mô hình đánh giá AI',
      },
      {
        id: 'sup-audit',
        label: 'Nhật ký hoạt động',
        path: '/sup/audit-trail',
        matchPrefixes: ['/sup/audit-trail', '/sup/rpt-10'],
        iconId: 'audit',
        keywords: ['nhat ky', 'audit', 'lich su', 'rpt-10'],
        description: 'Truy vết lịch sử phê duyệt & thay đổi hồ sơ',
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
        label: 'Thông báo bàn giao',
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

const FULL_BLEED_PATTERNS = [
  /^\/(pm|sup)\/alignment(\/|$)/i,
  /^\/(pm|sup)\/projects\/[^/]+\/alignment(\/|$)/i,
  /^\/(pm|sup)\/drone-mission(\/|$)/i,
  /^\/(pm|sup)\/ai-inbox(\/|$)/i,
  /^\/(pm|sup)\/cases(\/|$)/i,
  /^\/(pm|sup)\/defects\/[^/]+\/verify/i,
  /^\/(pm|sup)\/surveys\/[^/]+(\/review)?$/i,
  /^\/(pm|sup)\/evidence-closeout(\/|$)/i,
]

export function getNavGroupsData(role: string | undefined): NavGroupCore[] {
  if (role === 'SUPERVISOR') return SUP_NAV_GROUPS
  if (role === 'PROJECT_MANAGER') return PM_NAV_GROUPS
  return []
}

export function isDirectPathActive(pathname: string, directPath: string): boolean {
  return pathname === directPath || pathname.startsWith(`${directPath}/`)
}

export function isSubItemActive(
  pathname: string,
  item: Pick<NavSubItemCore, 'path' | 'matchPrefixes'>,
): boolean {
  if (item.path.endsWith('/projects') && /^\/(pm|sup)\/projects\/[^/]+\/alignment/i.test(pathname)) {
    return false
  }
  if (item.path.endsWith('/alignment') && /^\/(pm|sup)\/projects\/[^/]+\/alignment/i.test(pathname)) {
    return true
  }
  if (pathname === item.path || pathname.startsWith(`${item.path}/`)) return true
  if (item.matchPrefixes?.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return true
  }
  return false
}

export function isFullBleedWorkspace(pathname: string): boolean {
  return FULL_BLEED_PATTERNS.some((pattern) => pattern.test(pathname))
}

function resolveDetailTitle(pathname: string, matchedItem: NavSubItemCore | null): string | null {
  if (/^\/(pm|sup)\/projects\/[^/]+\/alignment$/i.test(pathname)) return null
  if (/^\/(pm|sup)\/projects\/[^/]+$/i.test(pathname)) return 'Chi tiết dự án'
  if (/^\/pm\/surveys\/create$/i.test(pathname)) return 'Tạo đợt bay'
  if (/^\/(pm|sup)\/surveys\/[^/]+\/review$/i.test(pathname)) return 'Kiểm duyệt khảo sát'
  if (/^\/(pm|sup)\/surveys\/[^/]+$/i.test(pathname) && pathname !== '/pm/surveys/create') {
    return 'Chi tiết đợt bay'
  }
  if (/^\/(pm|sup)\/drone-mission(\/[^/]+)?$/i.test(pathname)) return 'Nhiệm vụ bay Drone'
  if (/^\/pm\/defects\/[^/]+\/verify/i.test(pathname)) return 'Thẩm định hư hỏng'
  if (/^\/pm\/repair-batches\/assign$/i.test(pathname)) return 'Phân công tổ đội'
  if (/^\/(pm|sup)\/(proposals|work-packages|repair-batches|approvals)\/[^/]+$/i.test(pathname)) {
    return /^\/sup\//i.test(pathname) ? 'Thẩm duyệt gói sửa chữa' : 'Chi tiết gói sửa chữa'
  }
  if (/^\/(pm|sup)\/acceptance\/[^/]+$/i.test(pathname)) return 'Chi tiết nghiệm thu đợt'
  if (/^\/(pm|sup)\/(evidence-closeout|work-orders)(\/[^/]+)?(\/confirm)?$/i.test(pathname)) {
    return 'Hồ sơ minh chứng & đóng đợt'
  }
  if (/^\/pm\/risk-analytics$/i.test(pathname)) return 'Báo cáo KPI & Hồ sơ'
  if (/^\/sup\/reports$/i.test(pathname)) return 'Báo cáo KPI & Hồ sơ'
  if (matchedItem && pathname !== matchedItem.path && !matchedItem.matchPrefixes?.includes(pathname)) {
    return matchedItem.label
  }
  return null
}

export function resolveRouteMeta(pathname: string, role?: string): RouteMeta {
  const inferredRole: NavRoleCode =
    role === 'SUPERVISOR'
      ? 'SUPERVISOR'
      : role === 'PROJECT_MANAGER'
        ? 'PROJECT_MANAGER'
        : pathname.startsWith('/sup')
          ? 'SUPERVISOR'
          : 'PROJECT_MANAGER'

  const basePath: '/pm' | '/sup' = inferredRole === 'SUPERVISOR' ? '/sup' : '/pm'
  const workspaceLabel =
    inferredRole === 'SUPERVISOR' ? 'Kỹ sư Giám sát · SUP' : 'Chỉ huy trưởng · PM'
  const dashboardPath = `${basePath}/dashboard`
  const groups = getNavGroupsData(inferredRole)
  const isFullBleed = isFullBleedWorkspace(pathname)

  if (pathname === dashboardPath || pathname === basePath) {
    return {
      workspaceLabel,
      groupTitle: 'Điều hành',
      pageTitle: 'Tổng quan',
      basePath,
      breadcrumbs: [{ label: 'Tổng quan' }],
      isFullBleed,
    }
  }

  for (const group of groups) {
    if (!group.items) continue
    const matchedItem = group.items.find((item) => isSubItemActive(pathname, item))
    if (!matchedItem) continue

    const detailTitle = resolveDetailTitle(pathname, matchedItem)
    const breadcrumbs: BreadcrumbCore[] = [
      { label: 'Tổng quan', href: dashboardPath },
      { label: group.title },
    ]

    if (detailTitle && detailTitle !== matchedItem.label) {
      breadcrumbs.push({ label: matchedItem.label, href: matchedItem.path })
      breadcrumbs.push({ label: detailTitle })
    } else {
      breadcrumbs.push({ label: matchedItem.label })
    }

    return {
      workspaceLabel,
      groupTitle: group.title,
      pageTitle: detailTitle ?? matchedItem.label,
      basePath,
      breadcrumbs,
      isFullBleed,
    }
  }

  return {
    workspaceLabel,
    groupTitle: 'Điều hành',
    pageTitle: 'Tổng quan',
    basePath,
    breadcrumbs: [{ label: 'Tổng quan', href: dashboardPath }],
    isFullBleed,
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
        id: `cmd-${targetRole.toLowerCase()}-${group.id}`,
        label: group.title,
        description:
          targetRole === 'SUPERVISOR'
            ? 'Bảng điều hành giám sát tổng hợp'
            : 'Bảng điều hành Chỉ huy trưởng dự án',
        group: 'Điều hướng nhanh',
        iconId: group.iconId,
        path: group.directPath,
        keywords: ['tong quan', 'dashboard', 'trang chu'],
        roles: [targetRole],
      })
      continue
    }

    for (const item of group.items ?? []) {
      routeCommands.push({
        id: `cmd-${item.id}`,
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
