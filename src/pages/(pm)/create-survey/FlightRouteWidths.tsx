import type { FlightRoute } from '../../../api/services/pm12FlightService'
import { flightRangeLabel } from './FlightRouteDiagram'

export function FlightRouteWidths({ sections }: { sections: FlightRoute['sections'] }) {
  if (!sections.length) return null
  return <section className="road-widths pm-flight-widths">
    <h3>Bề rộng theo đoạn</h3>
    <div className="pm-flight-ledger-label">STT</div>
    <ol className="road-parts" role="list">
      {sections.map((part, index) => <li key={part.sectionId + ':' + part.fromM}>
        <span className="pm-stt">{index + 1}</span>
        <span>{flightRangeLabel(part)}</span>
        <strong>{part.widthM} m</strong>
      </li>)}
    </ol>
  </section>
}
