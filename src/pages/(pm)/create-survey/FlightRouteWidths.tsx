import type { FlightRoute } from '../../../api/services/pm12FlightService'
import { flightRangeLabel } from './FlightRouteDiagram'

export function FlightRouteWidths({ sections, version }: { sections: FlightRoute['sections']; version: string }) {
  if (!sections.length) return null
  return <section className="pm-flight-widths">
    <h3>Bề rộng theo đoạn <span className="pm-flight-meta">({version})</span></h3>
    <div className="pm-flight-ledger-label">STT</div>
    <ol role="list">
      {sections.map((part, index) => <li key={part.sectionId + ':' + part.fromM}>
        <span className="pm-flight-meta">{index + 1}</span>
        <span>{flightRangeLabel(part)}</span>
        <strong>{part.widthM} m</strong>
      </li>)}
    </ol>
  </section>
}
