import { RouteMapLayout, RouteMapRole, RouteMapSearch } from '../RouteMapLayout'
import { useContext, useState, type ReactNode } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import * as Popover from '@radix-ui/react-popover'
import { PanelRightClose, PanelRightOpen, Search, SlidersHorizontal } from 'lucide-react'
import './mapInspector.css'

export function MapInspector({ routeSelected, tools, widths, total, count, routes, points, children, active, onChange, collapsed, onCollapse }: {
  routeSelected?: boolean
  tools?: ReactNode
  widths?: ReactNode
  total?: number
  count: number
  routes: ReactNode
  points: ReactNode
  children: ReactNode
  active: string
  onChange: (name: string) => void
  collapsed: boolean
  onCollapse: (collapsed: boolean) => void
}) {
  const role = useContext(RouteMapRole)
  if (role) return <RouteMapLayout routeSelected={routeSelected} tools={tools} widths={widths} total={total ?? count} supervisor={role === 'sup'} count={count} points={points} routes={routes}>
    {children}
  </RouteMapLayout>
  return <div className="map-inspector" data-collapsed={collapsed}>
    <section className="map-inspector-stage">
      {children}
      <button type="button" className="map-inspector-toggle" aria-expanded={!collapsed}
        aria-label={collapsed ? 'Mở danh sách' : 'Thu gọn danh sách'} title={collapsed ? 'Mở danh sách' : 'Thu gọn danh sách'}
        onClick={() => onCollapse(!collapsed)}>
        {collapsed ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />}
      </button>
    </section>
    <Tabs.Root className="map-inspector-panel" hidden={collapsed} value={active} onValueChange={onChange}>
      <Tabs.List aria-label="Dữ liệu bản đồ">
        <Tabs.Trigger value="routes">Tuyến bảo hành</Tabs.Trigger>
        <Tabs.Trigger value="points">Điểm đã xác nhận</Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="routes">{routes}</Tabs.Content>
      <Tabs.Content value="points">{points}</Tabs.Content>
    </Tabs.Root>
  </div>
}

export function MapSearch({ chips, label, value, children, filtered }: {
  label: string
  value?: string
  children?: ReactNode
  filtered?: boolean
  chips?: string[]
}) {
  const [open, setOpen] = useState(false)
  const role = useContext(RouteMapRole)
  if (role) return <RouteMapSearch label={label} value={value} chips={chips}>{children}</RouteMapSearch>
  return <div className="map-search">
    <input type="search" name="search" aria-label={label} placeholder={label} defaultValue={value} maxLength={255} />
    <button type="submit" aria-label={label} title={label}><Search size={16} /></button>
    {children && <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger type="button" aria-label="Bộ lọc nâng cao" title="Bộ lọc nâng cao" data-filtered={filtered}>
        <SlidersHorizontal size={16} />
      </Popover.Trigger>
      <Popover.Content align="end" sideOffset={6} className="map-search-filters" aria-label="Bộ lọc nâng cao">
        <strong>Bộ lọc nâng cao</strong>
        {children}
        <button type="button" className="map-apply" onClick={event => {
          event.currentTarget.form?.requestSubmit()
          setOpen(false)
        }}>Áp dụng</button>
      </Popover.Content>
    </Popover.Root>}
  </div>
}
