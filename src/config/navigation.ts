import React from 'react'
import {
  LayoutDashboard,
  FolderKanban,
  Route,
  PlaneTakeoff,
  Inbox,
  Zap,
  Boxes,
  ShieldCheck,
  ClipboardList,
  GitCompare,
  BarChart3,
  Sparkles,
  History,
  Sliders,
  Users,
  Bell,
  UserCircle,
  SunMoon,
  PanelLeft,
} from 'lucide-react'
import { RoleCode } from '../types/enums'
import {
  getNavGroupsData,
  getAuthorizedCommandsData,
  getRoleDashboardPath,
  getRouteRegistryForRole,
  isDirectPathActive,
  isSubItemActive,
  isFullBleedWorkspace,
  matchRouteNode,
  resolveRouteMeta,
  type BreadcrumbCore,
  type DynamicBreadcrumbSlot,
  type NavIconId,
  type NavSubItemCore,
  type NavGroupCore,
  type ResolveRouteOptions,
  type RouteMatchResult,
  type RouteMeta,
  type RoutePermissionTag,
  type RouteRegistryNode,
  type CommandSpecCore,
} from './navigationCore'

export type NavIconComponent = React.ComponentType<{ className?: string }>

export const NAV_ICON_MAP: Record<NavIconId, NavIconComponent> = {
  dashboard: LayoutDashboard,
  projects: FolderKanban,
  alignment: Route,
  surveys: PlaneTakeoff,
  inbox: Inbox,
  dispatch: Zap,
  proposals: Boxes,
  acceptance: ShieldCheck,
  fieldTasks: ClipboardList,
  offline: GitCompare,
  reports: BarChart3,
  research: Sparkles,
  audit: History,
  retention: Sliders,
  personnel: Users,
  drones: PlaneTakeoff,
  notifications: Bell,
  profile: UserCircle,
  theme: SunMoon,
  sidebar: PanelLeft,
}

export interface NavSubItem extends NavSubItemCore {
  icon: NavIconComponent
}

export interface NavGroup extends Omit<NavGroupCore, 'items'> {
  icon: NavIconComponent
  items?: NavSubItem[]
}

export interface CommandSpec extends CommandSpecCore {
  icon: NavIconComponent
}

export function getNavGroups(role: RoleCode | undefined): NavGroup[] {
  return getNavGroupsData(role).map((group) => ({
    ...group,
    icon: NAV_ICON_MAP[group.iconId],
    items: group.items?.map((item) => ({
      ...item,
      icon: NAV_ICON_MAP[item.iconId],
    })),
  }))
}

export function getAuthorizedCommands(role: RoleCode | undefined): CommandSpec[] {
  return getAuthorizedCommandsData(role).map((cmd) => ({
    ...cmd,
    icon: NAV_ICON_MAP[cmd.iconId],
  }))
}

export {
  getRoleDashboardPath,
  getRouteRegistryForRole,
  isDirectPathActive,
  isSubItemActive,
  isFullBleedWorkspace,
  matchRouteNode,
  resolveRouteMeta,
  type BreadcrumbCore,
  type DynamicBreadcrumbSlot,
  type NavIconId,
  type ResolveRouteOptions,
  type RouteMatchResult,
  type RouteMeta,
  type RoutePermissionTag,
  type RouteRegistryNode,
}
