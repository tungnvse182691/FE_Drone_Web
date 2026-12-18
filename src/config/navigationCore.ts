/**
 * Pure navigation metadata, route resolution, and RBAC Command Palette definitions.
 * Zero React/DOM dependencies so both Vite/TypeScript and `node --test` can execute this module directly.
 */

export type NavRoleCode = 'PROJECT_MANAGER' | 'SUPERVISOR'

export type NavIconId =
  | 'dashboard'
  | 'projects'
  | 'map'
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
  action?: 'toggle-sidebar'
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
        label: 'Bản đồ vận hành',
        path: '/pm/map',
        iconId: 'map',
        keywords: ['ban do', 'van hanh', 'vi tri', 'tuyen'],
        description: 'Bản đồ vận hành tổng thể tuyến và điểm hư hỏng',
      },
      {
        id: 'pm-alignment',
        label: 'Tim tuyến & phân đoạn',
        path: '/pm/alignment',
        matchPrefixes: ['/pm/alignment'],
        iconId: 'alignment',
        keywords: ['gis', 'ban do', 'ly trinh', 'km', 'tuyen'],
        description: 'Biên tập tim tuyến GIS, bề rộng & phân đoạn lý trình',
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
        description: 'Cấu hình quy tắc sửa nhanh cấp dự án',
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
        keywords: ['ai', 'ung vien', 'tham dinh'],
        description: 'Thẩm định ứng viên hư hỏng từ ảnh/video Drone',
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
        keywords: ['kho loi', 'hu hong', 'defect'],
        description: 'Danh sách hư hỏng đã xác nhận trên tuyến',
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
        path: '/pm/calendar',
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
        label: 'Nghiệm thu sửa chữa',
        path: '/pm/acceptance',
        matchPrefixes: ['/pm/acceptance', '/pm/evidence-closeout', '/pm/work-orders'],
        iconId: 'acceptance',
        keywords: ['nghiem thu', 'dong dot', 'hoan thanh', 'minh chung'],
        description: 'Hồ sơ minh chứng trước/sau & đóng đợt sửa chữa',
      },
      {
        id: 'pm-publication',
        label: 'Công bố tiến độ',
        path: '/pm/publication',
        matchPrefixes: ['/pm/publication'],
        iconId: 'reports',
        keywords: ['cong bo', 'tien do', 'nguoi dan'],
        description: 'Theo dõi tiến độ công bố theo từng phản ánh',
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
        label: 'Báo cáo chỉ số',
        path: '/pm/reports',
        matchPrefixes: ['/pm/reports', '/pm/risk-analytics'],
        iconId: 'reports',
        keywords: ['kpi', 'bao cao', 'rui ro', 'thong ke'],
        description: 'Tổng hợp chỉ số SLA, tiến độ & rủi ro bảo hành',
      },
      {
        id: 'pm-research',
        label: 'Kiểm định mô hình AI',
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
  { id: 'dashboard', title: 'Tổng quan', iconId: 'dashboard', directPath: '/sup/dashboard' },
  { id: 'projects', title: 'Dự án & tuyến', iconId: 'projects', items: [
    { id: 'sup-projects', label: 'Danh mục dự án', path: '/sup/projects', iconId: 'projects' },
    { id: 'sup-map', label: 'Bản đồ vận hành', path: '/sup/map', iconId: 'map' },
    { id: 'sup-alignment', label: 'Tim tuyến & phân đoạn', path: '/sup/alignment', matchPrefixes: ['/sup/alignment'], iconId: 'alignment' },
    { id: 'sup-personnel-project', label: 'Nhân sự dự án', path: '/sup/team', matchPrefixes: ['/sup/team'], iconId: 'personnel' },
  ] },
  { id: 'cases', title: 'Xử lý hư hỏng', iconId: 'inbox', items: [
    { id: 'sup-cases', label: 'Điều phối phản ánh', path: '/sup/cases', matchPrefixes: ['/sup/cases', '/sup/ai-inbox'], iconId: 'inbox' },
    { id: 'sup-case-history', label: 'Lịch sử phản ánh', path: '/sup/history', iconId: 'audit' },
    { id: 'sup-fast-track', label: 'Kết quả hiện trường', path: '/sup/fast-track', matchPrefixes: ['/sup/fast-track', '/sup/dispatch'], iconId: 'dispatch' },
    { id: 'sup-defects', label: 'Kho lỗi', path: '/sup/defects', iconId: 'inbox' },
  ] },
  { id: 'field', title: 'Điều phối hiện trường', iconId: 'surveys', items: [
    { id: 'sup-calendar', label: 'Lịch công việc', path: '/sup/calendar', iconId: 'fieldTasks' },
    { id: 'sup-field-tasks', label: 'Nhiệm vụ đội', path: '/sup/field-tasks', iconId: 'fieldTasks' },
    { id: 'sup-offline', label: 'Đồng bộ ngoại tuyến', path: '/sup/offline', matchPrefixes: ['/sup/offline', '/sup/conflicts', '/sup/conflict-center'], iconId: 'offline' },
  ] },
  { id: 'repairs', title: 'Sửa chữa', iconId: 'proposals', items: [
    { id: 'sup-proposals', label: 'Duyệt kế hoạch', path: '/sup/proposals', matchPrefixes: ['/sup/proposals', '/sup/work-packages', '/sup/repair-batches', '/sup/approvals'], iconId: 'proposals' },
    { id: 'sup-acceptance', label: 'Nghiệm thu', path: '/sup/acceptance', matchPrefixes: ['/sup/acceptance', '/sup/evidence-closeout', '/sup/field-acceptance', '/sup/signoff'], iconId: 'acceptance' },
    { id: 'sup-closed', label: 'Lịch sử sửa chữa', path: '/sup/closed', matchPrefixes: ['/sup/closed'], iconId: 'audit' },
  ] },
  { id: 'reports', title: 'Báo cáo & hồ sơ', iconId: 'reports', items: [
    { id: 'sup-reports', label: 'Báo cáo chỉ số', path: '/sup/reports', matchPrefixes: ['/sup/reports', '/sup/risk-analytics'], iconId: 'reports' },
    { id: 'sup-exports', label: 'Xuất hồ sơ', path: '/sup/exports', matchPrefixes: ['/sup/exports'], iconId: 'reports' },
    { id: 'sup-research', label: 'Kiểm định mô hình AI', path: '/sup/research-validation', matchPrefixes: ['/sup/research-validation', '/sup/rpt-09'], iconId: 'research' },
    { id: 'sup-audit', label: 'Nhật ký hoạt động', path: '/sup/audit-trail', matchPrefixes: ['/sup/audit-trail', '/sup/rpt-10'], iconId: 'audit' },
  ] },
  { id: 'admin', title: 'Quản trị', iconId: 'retention', items: [
    { id: 'sup-personnel', label: 'Tài khoản', path: '/sup/personnel', matchPrefixes: ['/sup/personnel'], iconId: 'personnel' },
    { id: 'sup-drones', label: 'Thiết bị Drone', path: '/sup/drones', iconId: 'drones' },
    { id: 'sup-defect-catalog', label: 'Danh mục lỗi', path: '/sup/system-control?tab=defect-catalog', iconId: 'inbox' },
    { id: 'sup-retention', label: 'Lưu trữ hồ sơ', path: '/sup/system-control?tab=retention-legal-hold', matchPrefixes: ['/sup/retention', '/sup/wf-12', '/sup/legal-hold'], iconId: 'retention' },
  ] },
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
  const [itemPath, itemQuery] = item.path.split('?')
  const [currentPath, currentQuery] = pathname.split('?')
  if (itemQuery) {
    if (currentPath !== itemPath) return false
    const expected = new URLSearchParams(itemQuery)
    const actual = new URLSearchParams(currentQuery ?? '')
    for (const [key, value] of expected) if (actual.get(key) !== value) return false
    return true
  }
  if (currentPath === '/pm/ai-inbox' && itemPath === '/pm/ai-inbox' &&
    new URLSearchParams(currentQuery).get('tab') === 'ai-candidates') return false
  if (currentPath === '/sup/system-control' && item.path === '/sup/system-control') {
    return !currentQuery
  }
  if (item.path.endsWith('/projects') && /^\/(pm|sup)\/projects\/[^/]+\/alignment/i.test(pathname)) {
    return false
  }
  if (item.path.endsWith('/alignment') && /^\/(pm|sup)\/projects\/[^/]+\/alignment/i.test(pathname)) {
    return true
  }
  if (currentPath === itemPath || currentPath.startsWith(`${itemPath}/`)) return true
  if (item.matchPrefixes?.some((prefix) => currentPath === prefix || currentPath.startsWith(`${prefix}/`))) {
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
