import { createContext, useRef, type ReactNode } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import './routeMap.css'

export const RouteMapRole = createContext<'pm' | 'sup' | null>(null)

export function RouteMapLayout({ routeSelected, tools, widths, total, supervisor, count, children, points, routes }: {
  supervisor: boolean
  routeSelected?: boolean
  tools?: ReactNode
  widths?: ReactNode
  total: number
  count: number
  children: ReactNode
  points: ReactNode
  routes: ReactNode
}) {
  return <>
    {supervisor && tools && <section className="panel route-tools">{tools}</section>}
    <div className="geo-layout">
      <section className="panel geo-map">
        <header><h2>Vị trí theo tuyến</h2><span>{count} điểm trong vùng nhìn</span></header>
        <div className="map-reading">{children}</div>
        {widths}
        {(supervisor || !routeSelected) && <p>{supervisor ? 'Chọn điểm trên bản đồ hoặc trong danh sách để định vị lỗi.' :
          'Chọn tuyến để xem bề rộng mặt đường và mật độ lỗi.'}</p>}
      </section>
      <aside className="geo-side">
        <section className="panel geo-points">
          <header><h2>{supervisor ? 'Danh sách lỗi' : 'Điểm đã xác nhận'}</h2><span>{total}</span></header>
          {!supervisor && tools}
          {points}
        </section>
        <section className="panel geo-routes">
          <header><h2>{supervisor ? 'Danh sách tuyến' : 'Tuyến bảo hành'}</h2></header>
          {routes}
        </section>
      </aside>
    </div>
  </>
}

export function RouteMapSearch({ label, value, chips = [], children }: {
  label: string
  value?: string
  chips?: string[]
  children?: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const applied = [value, ...chips].filter(Boolean)
  return <div className="route-search">
    <div className="ux-toolbar">
      <input ref={search} type="search" name="search" aria-label={label} placeholder={label} defaultValue={value} maxLength={255} />
      <button className="btn" type="submit" aria-label={label}><Search size={16} /></button>
      {children && <button className="btn" type="button" aria-label={'Bộ lọc · ' + label}
        onClick={() => dialog.current?.showModal()}><SlidersHorizontal size={16} /><span>Bộ lọc</span></button>}
    </div>
    {applied.length > 0 && <div className="ux-chips">
      {applied.map((text, index) => <span key={index}>{text}</span>)}
      <button type="button" aria-label={'Xóa lọc · ' + label} onClick={() => {
        if (search.current) search.current.value = ''
        search.current?.form?.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach(field => {
          field.value = field.name === 'sort' ? 'codeAsc' : ''
        })
        search.current?.form?.requestSubmit()
      }}><X size={14} /></button>
    </div>}
    {children && <dialog className="ux-filter" ref={dialog} aria-label={'Bộ lọc · ' + label}
      onClose={() => search.current?.form?.reset()}
      onKeyDown={event => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
          event.preventDefault()
          search.current?.form?.requestSubmit()
          dialog.current?.close()
        }
      }}>
      <header><h2>{label}</h2><button className="btn" type="button" aria-label="Đóng" onClick={() => dialog.current?.close()}><X size={16} /></button></header>
      {children}
      <button className="btn primary" type="button" onClick={() => {
        search.current?.form?.requestSubmit()
        dialog.current?.close()
      }}>Áp dụng</button>
    </dialog>}
  </div>
}

const quantity = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })

export function RouteWidthCards({ widthRows, widthIndex, expanded, onChoose }: {
  widthRows: { fromM: number; toM: number; widthM: number }[]
  widthIndex?: number
  expanded?: boolean
  onChoose: (index: number) => void
}) {
  const maxWidth = widthRows.reduce((max, section) => Math.max(max, section.widthM), 0)
  return <details open={expanded} className="map-widths road-widths"><summary>Bề rộng mặt đường</summary>
    <div className="grid gap-2">
      <div className="rg-geo-panel-head">
        <span>Cùng tỷ lệ, chọn đoạn để xem gần</span>
      </div>
      <div className="road-parts">
        {widthRows.map((row, index) => <button key={row.fromM} type="button" aria-pressed={widthIndex === index}
          onClick={() => onChoose(index)}>
          <span>Đoạn {index + 1}</span><strong>{quantity.format(row.widthM)} m</strong>
          <span className="rg-geo-width-scale" aria-hidden="true"><i style={{ width: `${row.widthM / maxWidth * 100}%` }} /></span>
          <small>{quantity.format(row.fromM)} – {quantity.format(row.toM)} m</small>
        </button>)}
      </div>
    </div>
  </details>
}
