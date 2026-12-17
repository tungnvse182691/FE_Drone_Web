import { useId } from 'react'
import type { FlightRange, FlightRoute } from '../../../api/services/pm12FlightService'

export const flightMetres = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
export const flightRangeLabel = ({ fromM, toM }: FlightRange) => flightMetres(fromM) + ' – ' + flightMetres(toM) + ' m'

export function FlightRouteDiagram({ sections, selected }: { sections: FlightRoute['sections']; selected?: FlightRange }) {
  const selectedId = useId()
  const end = sections.at(-1)?.toM ?? 0
  const maxWidth = Math.max(...sections.map(section => section.widthM))
  if (end <= 0 || maxWidth <= 0) return null
  const x = (metres: number) => 900 * metres / end
  const edges = [-1, 1].map(side => {
    const y = (width: number) => 32 + 24 * side * width / maxWidth
    let path = 'M 0 ' + y(sections[0].widthM)
    for (let i = 0; i < sections.length - 1; i++) {
      const section = sections[i], next = sections[i + 1]
      const boundary = x(section.toM)
      const span = Math.min(42, x(section.toM - section.fromM) / 2, x(next.toM - next.fromM) / 2)
      path += ' H ' + (boundary - span) + ' C ' + boundary + ' ' + y(section.widthM) + ' ' + boundary + ' ' + y(next.widthM)
        + ' ' + (boundary + span) + ' ' + y(next.widthM)
    }
    return path + ' H 900'
  })
  return <div className="pm-flight-track space-y-2">
    <div className="pm-flight-head">
      <h3 className="font-semibold text-sm">Sơ đồ bề rộng tuyến</h3>
      {selected && <span className="pm-flight-meta text-[var(--accent-ink)]">{flightRangeLabel(selected)}</span>}
    </div>
    <svg viewBox="-2 0 904 64" preserveAspectRatio="none" className="block h-16 w-full" role="img"
      aria-label={selected ? 'Hai mép đường. Màu cam đánh dấu chặng ' + flightRangeLabel(selected) : 'Hai mép đường và tim tuyến'}>
      {selected && <defs><clipPath id={selectedId}><rect x={x(selected.fromM)} width={x(selected.toM - selected.fromM)} height="64" /></clipPath></defs>}
      <path d="M 0 32 H 900" fill="none" stroke="var(--text-muted)" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
      {edges.map(path => <path key={path} d={path} fill="none" stroke="var(--text-muted)" vectorEffect="non-scaling-stroke" />)}
      {selected && <g clipPath={'url(#' + selectedId + ')'}>{edges.map(path => <path key={path} d={path} fill="none"
        stroke="var(--accent)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />)}</g>}
    </svg>
    <div className="pm-flight-track-axis"><span>0 m</span><span>Bề rộng phóng đại</span><span>{flightMetres(end)} m</span></div>
  </div>
}
