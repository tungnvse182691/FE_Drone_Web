import { useEffect, useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { ChevronDown, ChevronRight, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import brandLogo from '@/assets/brand-logo.webp'
import { getNavGroups } from '@/config/navigation'
import { useAuthStore } from '@/store/authStore'
import { RoleCode } from '@/types/enums'

const navGroups = getNavGroups(RoleCode.SUPERVISOR)
const compact = '(max-width: 1024px)'

function DispatchNavigation({ collapsed = false, close }: { collapsed?: boolean; close?: () => void }) {
  const [openGroup, setOpenGroup] = useState<string | null>('cases')

  return <>
    <Link className="rg-v2-brand" to="/sup/dashboard" aria-label="Hoàng Hải — Tổng quan" onClick={close}>
      <img src={brandLogo} width="36" height="36" alt="" />
      <span>Hoàng Hải<small>Hệ thống bảo trì bảo hành</small></span>
    </Link>
    <nav className="rg-v2-nav" aria-label="Chức năng giám sát">
      {navGroups.map(({ id, title, directPath, items, icon: Icon }) => {
        const open = openGroup === id
        const label = id === 'cases' ? 'Phản ánh' : title
        if (collapsed && items) return (
          <div className="rg-v2-nav-group" key={id} data-active={id === 'cases' || undefined}>
            <Dropdown.Root modal={false}>
              <Dropdown.Trigger className="rg-v2-nav-parent" aria-label={label} title={label}>
                <Icon />
              </Dropdown.Trigger>
              <Dropdown.Portal>
                <Dropdown.Content className="rg-v2 rg-v2-nav-popover" side="right" align="start" sideOffset={9}>
                  {items.map(item => (
                    <Dropdown.Item key={item.id} asChild>
                      <Link to={item.path} aria-current={item.id === 'sup-cases' ? 'page' : undefined}>
                        {item.id === 'sup-cases' ? 'Điều phối phản ánh' : item.label}
                      </Link>
                    </Dropdown.Item>
                  ))}
                </Dropdown.Content>
              </Dropdown.Portal>
            </Dropdown.Root>
          </div>
        )
        return (
          <div className="rg-v2-nav-group" key={id} data-active={id === 'cases' || undefined}>
            {directPath
              ? <Link className="rg-v2-nav-parent" to={directPath} aria-label={label} title={collapsed ? label : undefined} onClick={close}>
                  <Icon /><span>{label}</span>
                </Link>
              : <button type="button" className="rg-v2-nav-parent" aria-label={label} title={collapsed ? label : undefined}
                  aria-expanded={open} onClick={() => setOpenGroup(open ? null : id)}>
                  <Icon /><span>{label}</span><ChevronDown className="rg-v2-nav-chevron" aria-hidden="true" />
                </button>}
            {items && open && <ul className="rg-v2-nav-links">
              {items.map(item => (
                <li key={item.id}>
                  <Link to={item.path} onClick={close} aria-current={item.id === 'sup-cases' ? 'page' : undefined}>
                    {item.id === 'sup-cases' ? 'Điều phối phản ánh' : item.label}
                  </Link>
                </li>
              ))}
            </ul>}
          </div>
        )
      })}
    </nav>
  </>
}

export function DispatchShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => window.matchMedia(compact).matches)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const user = useAuthStore(state => state.user)
  const name = user?.full_name?.trim() || user?.email?.split('@')[0] || 'Giám sát'
  const initials = name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('vi')

  useEffect(() => {
    const media = window.matchMedia(compact)
    const mobile = window.matchMedia('(max-width: 767px)')
    const resize = () => setCollapsed(media.matches)
    const closeDesktopDrawer = () => { if (!mobile.matches) setDrawerOpen(false) }
    media.addEventListener('change', resize)
    mobile.addEventListener('change', closeDesktopDrawer)
    return () => {
      media.removeEventListener('change', resize)
      mobile.removeEventListener('change', closeDesktopDrawer)
    }
  }, [])

  return (
    <div className="rg-v2 rg-v2-shell" data-collapsed={collapsed || undefined}>
      <aside className="rg-v2-sidebar" aria-label="Điều hướng giám sát">
        <DispatchNavigation collapsed={collapsed} />
      </aside>
      <div className="rg-v2-workspace">
        <header className="rg-v2-topbar">
          <button type="button" className="rg-v2-icon-button rg-v2-collapse" aria-label={collapsed ? 'Mở rộng điều hướng' : 'Thu gọn điều hướng'}
            aria-expanded={!collapsed} onClick={() => setCollapsed(value => !value)}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
            <Dialog.Trigger type="button" className="rg-v2-icon-button rg-v2-mobile-menu" aria-label="Mở điều hướng">
              <Menu size={20} />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="rg-v2 rg-v2-overlay" />
              <Dialog.Content className="rg-v2 rg-v2-drawer" aria-describedby={undefined}>
                <Dialog.Title className="sr-only">Điều hướng giám sát</Dialog.Title>
                <Dialog.Close className="rg-v2-drawer-close" aria-label="Đóng điều hướng"><X size={18} /></Dialog.Close>
                <DispatchNavigation close={() => setDrawerOpen(false)} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <nav className="rg-v2-breadcrumb" aria-label="Đường dẫn">
            <span>Phản ánh</span><ChevronRight size={14} aria-hidden="true" />
            <span aria-current="page">Điều phối</span>
          </nav>
          <Link className="rg-v2-account" to="/sup/profile" aria-label={`Tài khoản ${name}`}>
            <span className="rg-v2-avatar" aria-hidden="true">{initials}</span>
            <span className="rg-v2-account-copy"><strong>{name}</strong><small>Giám sát</small></span>
          </Link>
        </header>
        <main className="rg-v2-content">{children}</main>
      </div>
    </div>
  )
}
