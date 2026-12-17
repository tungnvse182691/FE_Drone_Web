import { useCallback, useEffect, useId, useState, type ReactElement, type ReactNode } from 'react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import './dashboardShell.css'

const sidebarPreference = 'roadguard.v2.sidebar'

function readSidebarPreference() {
  try {
    const saved = window.localStorage.getItem(sidebarPreference)
    if (saved === 'collapsed' || saved === 'expanded') return saved === 'collapsed'
  } catch {
    // Navigation still works when local storage is unavailable.
  }
  return false
}

export function Sidebar({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return <aside className="rg-v2-sidebar" id={id} aria-label={label}>{children}</aside>
}

export function Header({ children }: { children: ReactNode }) {
  return <header className="rg-v2-topbar">{children}</header>
}

export function Main({ children, office }: { children: ReactNode; office?: boolean }) {
  return <main id="main-content" tabIndex={-1} className={office ? "rg-v2-content rg-v2-office" : "rg-v2-content"}>{children}</main>
}

export function SidebarTooltip({ label, children }: { label?: string; children: ReactElement }) {
  if (!label) return children
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="rg-v2 rg-v2-sidebar-tooltip" side="right" sideOffset={8}>{label}</Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

export function DashboardShell({ navigation, navigationLabel, header, children, office, commandOpen }: {
  navigation: (options: { collapsed: boolean }) => ReactNode
  office?: boolean
  commandOpen?: boolean
  navigationLabel: string
  header: ReactNode
  children: ReactNode
}) {
  const sidebarId = useId()
  const [collapsed, setCollapsed] = useState(readSidebarPreference)

  const toggleSidebar = useCallback(() => {
    const next = !collapsed
    setCollapsed(next)
    try {
      window.localStorage.setItem(sidebarPreference, next ? 'collapsed' : 'expanded')
    } catch {
      // The current session still keeps the chosen width.
    }
  }, [collapsed])

  useEffect(() => {
    if (!office || commandOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.repeat || event.isComposing || event.key.toLowerCase() !== 'b') return
      event.preventDefault()
      toggleSidebar()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [office, commandOpen, toggleSidebar])

  return (
    <Tooltip.Provider delayDuration={250}>
      <div className="rg-v2 rg-v2-shell" data-collapsed={collapsed || undefined}>
        {office && <a href="#main-content" className="rg-office-skip">Đến nội dung chính</a>}
        <Sidebar id={sidebarId} label={navigationLabel}>{navigation({ collapsed })}</Sidebar>
        <div className="rg-v2-workspace">
          <Header>
            <button type="button" className="rg-v2-icon-button rg-v2-collapse"
              aria-label={collapsed ? 'Mở rộng điều hướng' : 'Thu gọn điều hướng'}
              aria-expanded={!collapsed} aria-controls={sidebarId} onClick={toggleSidebar}>
              {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
            </button>
            <span className="rg-v2-header-divider" aria-hidden="true" />
            {header}
          </Header>
          <Main office={office}>{children}</Main>
        </div>
      </div>
    </Tooltip.Provider>
  )
}
