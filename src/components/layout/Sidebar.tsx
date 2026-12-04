import React, { useState, useEffect } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { ChevronIcon } from '@/components/arc/icon-morph/icon-morph'
import {
  LayoutDashboard,
  FolderKanban,
  PlaneTakeoff,
  Inbox,
  Boxes,
  ClipboardList,
  BarChart3,
  ShieldCheck,
  Zap,
  Sparkles,
  History,
  Sliders,
  Users,
  GitCompare,
  Route,
  Bell,
  UserCircle,
} from 'lucide-react'

interface NavSubItem {
  label: string
  path: string
  matchPrefixes?: string[]
  icon: React.ComponentType<{ className?: string }>
}

interface NavGroup {
  id: string
  title: string
  icon: React.ComponentType<{ className?: string }>
  items?: NavSubItem[]
  directPath?: string
}

export const Sidebar: React.FC<{ open: boolean; onCloseMobile?: () => void }> = ({ open, onCloseMobile }) => {
  const { user } = useAuthStore()
  const location = useLocation()
  const isPM = user?.role === RoleCode.PROJECT_MANAGER

  const pmNavGroups: NavGroup[] = [
    {
      id: 'dashboard',
      title: 'Tổng quan',
      icon: LayoutDashboard,
      directPath: '/pm/dashboard',
    },
    {
      id: 'projects',
      title: 'Dự án bảo hành',
      icon: FolderKanban,
      items: [
        { label: 'Danh mục dự án', path: '/pm/projects', icon: FolderKanban },
        { label: 'Tim tuyến & Phân đoạn', path: '/pm/alignment', matchPrefixes: ['/pm/alignment'], icon: Route },
      ],
    },
    {
      id: 'surveys',
      title: 'Khảo sát & Tiếp nhận',
      icon: PlaneTakeoff,
      items: [
        { label: 'Đợt bay Drone', path: '/pm/surveys', matchPrefixes: ['/pm/surveys', '/pm/drone-mission', '/pm/defects'], icon: PlaneTakeoff },
        { label: 'Hộp thư tiếp nhận lỗi', path: '/pm/ai-inbox', icon: Inbox },
        { label: 'Điều phối nhanh', path: '/pm/fast-track', matchPrefixes: ['/pm/fast-track', '/pm/dispatch'], icon: Zap },
      ],
    },
    {
      id: 'construction',
      title: 'Sửa chữa & Hiện trường',
      icon: Boxes,
      items: [
        { label: 'Gói sửa chữa', path: '/pm/proposals', matchPrefixes: ['/pm/proposals', '/pm/work-packages', '/pm/repair-batches'], icon: Boxes },
        { label: 'Nghiệm thu', path: '/pm/acceptance', matchPrefixes: ['/pm/acceptance', '/pm/evidence-closeout', '/pm/work-orders'], icon: ShieldCheck },
        { label: 'Đo đạc hiện trường', path: '/pm/field-tasks', icon: ClipboardList },
        { label: 'Điều phối ngoại tuyến', path: '/pm/offline', icon: GitCompare },
      ],
    },
    {
      id: 'reports',
      title: 'Báo cáo & Hồ sơ',
      icon: BarChart3,
      items: [
        { label: 'Báo cáo KPI', path: '/pm/reports', matchPrefixes: ['/pm/reports', '/pm/risk-analytics'], icon: BarChart3 },
        { label: 'Thực nghiệm AI', path: '/pm/research-validation', matchPrefixes: ['/pm/research-validation', '/pm/rpt-09'], icon: Sparkles },
        { label: 'Nhật ký hoạt động', path: '/pm/audit-trail', matchPrefixes: ['/pm/audit-trail', '/pm/rpt-10'], icon: History },
        { label: 'Lưu trữ hồ sơ', path: '/pm/retention', matchPrefixes: ['/pm/retention', '/pm/system-control', '/pm/legal-hold'], icon: Sliders },
        { label: 'Nhân sự dự án', path: '/pm/personnel', matchPrefixes: ['/pm/personnel', '/pm/team'], icon: Users },
        { label: 'Thông báo bàn giao', path: '/pm/notifications', icon: Bell },
        { label: 'Hồ sơ cá nhân', path: '/pm/profile', icon: UserCircle },
      ],
    },
  ]

  const supNavGroups: NavGroup[] = [
    {
      id: 'dashboard',
      title: 'Tổng quan',
      icon: LayoutDashboard,
      directPath: '/sup/dashboard',
    },
    {
      id: 'projects',
      title: 'Dự án & Tim tuyến',
      icon: FolderKanban,
      items: [
        { label: 'Danh mục dự án', path: '/sup/projects', icon: FolderKanban },
        { label: 'Thẩm duyệt tim tuyến', path: '/sup/alignment', matchPrefixes: ['/sup/alignment'], icon: Route },
      ],
    },
    {
      id: 'surveys',
      title: 'Khảo sát & Tiếp nhận',
      icon: PlaneTakeoff,
      items: [
        { label: 'Tiếp nhận phản ánh', path: '/sup/cases', matchPrefixes: ['/sup/cases', '/sup/ai-inbox'], icon: Inbox },
        { label: 'Giám sát Drone', path: '/sup/surveys', matchPrefixes: ['/sup/surveys', '/sup/drone-mission'], icon: PlaneTakeoff },
        { label: 'Xử lý cấp bách', path: '/sup/fast-track', matchPrefixes: ['/sup/fast-track', '/sup/dispatch'], icon: Zap },
      ],
    },
    {
      id: 'approval',
      title: 'Thẩm duyệt & Nghiệm thu',
      icon: Boxes,
      items: [
        { label: 'Phê duyệt gói', path: '/sup/proposals', matchPrefixes: ['/sup/proposals', '/sup/work-packages', '/sup/repair-batches', '/sup/approvals'], icon: Boxes },
        { label: 'Nghiệm thu đóng đợt', path: '/sup/acceptance', matchPrefixes: ['/sup/acceptance', '/sup/evidence-closeout'], icon: ShieldCheck },
        { label: 'Nghiệm thu hiện trường', path: '/sup/field-tasks', icon: ClipboardList },
        { label: 'Điều phối ngoại tuyến', path: '/sup/offline', icon: GitCompare },
      ],
    },
    {
      id: 'reports',
      title: 'Báo cáo & Quản trị',
      icon: BarChart3,
      items: [
        { label: 'Phân tích rủi ro', path: '/sup/risk-analytics', matchPrefixes: ['/sup/risk-analytics', '/sup/reports'], icon: BarChart3 },
        { label: 'Kiểm định mô hình', path: '/sup/research-validation', matchPrefixes: ['/sup/research-validation', '/sup/rpt-09'], icon: Sparkles },
        { label: 'Nhật ký hoạt động', path: '/sup/audit-trail', matchPrefixes: ['/sup/audit-trail', '/sup/rpt-10'], icon: History },
        { label: 'Nhân sự & Phân quyền', path: '/sup/personnel', matchPrefixes: ['/sup/personnel', '/sup/team'], icon: Users },
        { label: 'Quản lý thiết bị Drone', path: '/sup/drones', icon: PlaneTakeoff },
        { label: 'Cấu hình hệ thống', path: '/sup/system-control', matchPrefixes: ['/sup/system-control', '/sup/admin', '/sup/retention', '/sup/legal-hold'], icon: Sliders },
        { label: 'Thông báo bàn giao', path: '/sup/notifications', icon: Bell },
        { label: 'Hồ sơ cá nhân', path: '/sup/profile', icon: UserCircle },
      ],
    },
  ]

  const navGroups = isPM ? pmNavGroups : supNavGroups

  const isSubItemActive = (item: NavSubItem) => {
    const p = location.pathname
    if (item.path.endsWith('/projects') && /^\/(pm|sup)\/projects\/[^/]+\/alignment/i.test(p)) return false
    if (item.path.endsWith('/alignment') && /^\/(pm|sup)\/projects\/[^/]+\/alignment/i.test(p)) return true
    if (p === item.path) return true
    if (p.startsWith(`${item.path}/`)) return true
    if (item.matchPrefixes?.some((prefix) => p === prefix || p.startsWith(`${prefix}/`))) return true
    return false
  }

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    projects: true,
    surveys: true,
    construction: true,
    approval: true,
    reports: true,
  })

  useEffect(() => {
    navGroups.forEach((group) => {
      if (group.items?.some(isSubItemActive)) {
        setOpenGroups((prev) => ({ ...prev, [group.id]: true }))
      }
    })
  }, [location.pathname, isPM])

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }))
  }

  return (
    <aside
      id="roadguard-navigation"
      aria-label="Điều hướng chính"
      inert={!open}
      className="rg-layout-sidebar flex flex-col justify-between overflow-hidden shrink-0 select-none"
    >
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
        <div className="px-3 py-2 mb-2 text-[10.5px] font-bold uppercase tracking-wider text-[var(--rg-rail-muted)] border-b border-[var(--rg-rail-border)] flex items-center justify-between">
          <span>{isPM ? 'Chỉ huy trưởng (PM)' : 'Giám sát (SUP)'}</span>
          <span className="w-2 h-2 rounded-full bg-emerald-500" title="Trực tuyến" />
        </div>

        {navGroups.map((group) => {
          const GroupIcon = group.icon
          const isOpen = Boolean(openGroups[group.id])

          if (group.directPath) {
            const isDirectActive = location.pathname === group.directPath || location.pathname.startsWith(`${group.directPath}/`)
            return (
              <NavLink
                key={group.id}
                to={group.directPath}
                onClick={onCloseMobile}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isDirectActive
                    ? 'bg-[var(--rg-rail-active-bg)] text-[var(--rg-rail-active-text)] border-l-3 border-[#f97316] shadow-2xs font-bold'
                    : 'text-[var(--rg-rail-text)] hover:text-[var(--rg-text)] hover:bg-[var(--rg-rail-hover-bg)]'
                }`}
              >
                <GroupIcon className={`w-4 h-4 shrink-0 ${isDirectActive ? 'text-[#f97316]' : 'opacity-75'}`} />
                <span className="truncate">{group.title}</span>
              </NavLink>
            )
          }

          const hasActiveChild = Boolean(group.items?.some(isSubItemActive))

          return (
            <div key={group.id} className="rounded-xl">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleGroup(group.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  hasActiveChild
                    ? 'text-[var(--rg-text)] bg-[var(--rg-rail-hover-bg)] font-bold'
                    : 'text-[var(--rg-rail-text)] hover:text-[var(--rg-text)] hover:bg-[var(--rg-rail-hover-bg)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <GroupIcon className={`w-4 h-4 shrink-0 ${hasActiveChild ? 'text-[#f97316]' : 'opacity-70'}`} />
                  <span className="truncate">{group.title}</span>
                </div>
                <ChevronIcon state={isOpen} size={15} className="opacity-70 shrink-0" />
              </button>

              {group.items && (
                <div className="rg-accordion-panel" data-open={isOpen ? 'true' : 'false'}>
                  <div className="rg-accordion-inner">
                    <div className="pl-3.5 pr-1 py-1 space-y-1 relative before:absolute before:left-4 before:top-2 before:bottom-2 before:w-[1.5px] before:bg-[var(--rg-rail-border)]">
                      {group.items.map((subItem) => {
                        const SubIcon = subItem.icon
                        const active = isSubItemActive(subItem)
                        return (
                          <NavLink
                            key={subItem.path}
                            to={subItem.path}
                            onClick={onCloseMobile}
                            className={`flex items-center gap-2.5 pl-4 pr-2.5 py-2 rounded-lg text-xs transition-all ${
                              active
                                ? 'bg-[var(--rg-rail-active-bg)] text-[var(--rg-rail-active-text)] font-bold border-l-3 border-[#f97316]'
                                : 'text-[var(--rg-rail-text)] hover:text-[var(--rg-text)] hover:bg-[var(--rg-rail-hover-bg)] font-medium'
                            }`}
                          >
                            <SubIcon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#f97316]' : 'opacity-70'}`} />
                            <span className="truncate">{subItem.label}</span>
                          </NavLink>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="p-3.5 border-t border-[var(--rg-rail-border)] text-[11px] text-[var(--rg-rail-muted)]">
        <div className="font-bold text-[var(--rg-text)]">Hoàng Hải RoadGuard</div>
        <div className="text-[10px] font-mono opacity-80">Hạ tầng đường bộ · TCVN</div>
      </div>
    </aside>
  )
}
