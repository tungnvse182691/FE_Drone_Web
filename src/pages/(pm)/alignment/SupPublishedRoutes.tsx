import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownAZ, ArrowUpZA, Search } from 'lucide-react'
import type { useGeometryReadModel } from './useGeometryReadModel'
import './supGeometry.css'

type Props = { projectId: string; model: ReturnType<typeof useGeometryReadModel> }

export function SupPublishedRoutes({ projectId, model }: Props) {
  const [query, setQuery] = useState('')
  const [descending, setDescending] = useState(false)
  const needle = query.trim().toLocaleLowerCase('vi')
  const routes = model.currentRoutes.filter(row =>
    [row.name, row.code].some(value => value?.toLocaleLowerCase('vi').includes(needle)))
    .sort((a, b) => (descending ? -1 : 1) * (a.name ?? '').localeCompare(b.name ?? '', 'vi', { numeric: true }))

  return <section className="panel sup-geometry" data-empty={!model.currentRoutes.length || undefined} aria-label="Tuyến đã công bố">
    <header><h2>Tuyến đã công bố</h2>
      <Link className="btn" to={'/sup/projects/' + encodeURIComponent(projectId)}>Hồ sơ dự án</Link>
    </header>
    {model.contextLoading ? <p role="status">Đang tải tuyến…</p> :
      model.contextError ? <p role="alert">{model.contextError} <button className="btn" onClick={model.retry}>Thử lại</button></p> :
      !model.currentRoutes.length ? <p>Dự án chưa có tuyến đã công bố.</p> :
      <>
        <div className="ux-toolbar sup-route-tools">
          <label><Search size={18} /><input type="search" value={query} onChange={e => setQuery(e.target.value)}
            aria-label="Tìm tuyến đã công bố" placeholder="Tên hoặc mã tuyến" /></label>
          <button className="btn" onClick={() => setDescending(value => !value)} aria-label="Đổi thứ tự tên tuyến">
            {descending ? <ArrowUpZA size={17} /> : <ArrowDownAZ size={17} />}
            {descending ? 'Tên Z – A' : 'Tên A – Z'}
          </button>
        </div>
        {!routes.length ? <p role="status">Không có tuyến phù hợp.</p> :
          <table><thead><tr><th>STT</th><th>Tuyến</th><th>Hình học công bố</th><th>Bản đồ</th></tr></thead>
            <tbody>{routes.map((route, index) => <tr key={route.roadSectionId}>
              <td>{index + 1}</td><td><strong>{route.name || route.code || 'Tuyến chưa đặt tên'}</strong></td>
              <td>Phiên bản {route.versionNo}</td><td>
                <button className="btn" onClick={() => {
                  model.openGeometry(route.roadSectionId, route.currentVersionId)
                  requestAnimationFrame(() => document.querySelector('main .rg-road-map, main .maplibregl-map')?.scrollIntoView({block: 'center'}))
                }}>Mở bản đồ</button>
              </td>
            </tr>)}</tbody>
          </table>}
      </>}
  </section>
}
