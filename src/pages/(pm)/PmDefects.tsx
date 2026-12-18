import { useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowUpRight, MapPin, Route } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { pm12InfiniteQueryOptions, selectPm12Session, type Pm12Session } from '../../api/pm12'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { crewTaskService } from '../../api/services/crewTaskService'
import { CrewPreview } from '../../components/ui/CrewPreview'
import { useBlobUrl } from '../../hooks/useBlobUrl'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { isMapPosition } from './alignment/operationsMapGeometry'
import { defectRequest, projectDefects, type DefectRecord } from './pmDefectRecords'
import './projects/officeProjects.css'
import './pmDefects.css'

const levels: Record<string, string> = {
  CRITICAL: 'Nghiêm trọng', HIGH: 'Cao', MEDIUM: 'Trung bình', LOW: 'Thấp', UNKNOWN: 'Chưa xác định',
}
const statuses: Record<string, string> = { VERIFIED: 'Đã xác minh', RESOLVED: 'Đã xử lý', CLOSED: 'Đã đóng' }

const statusLabel = (value: string) => Object.prototype.hasOwnProperty.call(statuses, value) ? statuses[value] : value

function Severity({ value }: { value?: string | null }) {
  return value && <span className="pill" data-level={value}>{Object.prototype.hasOwnProperty.call(levels, value) ? levels[value] : value}</span>
}

type Scope = { projectId: string; session: Pm12Session }

function Photo({ projectId, session, item }: Scope & { item: DefectRecord }) {
  const photo = item.previewEvidence
  const [broken, setBroken] = useState(false)
  const image = useQuery({
    queryKey: ['pm-defect-photo', ...session, projectId, item.defectId, photo?.fileId, photo?.sourceId],
    enabled: !!photo?.fileId && !!photo.sourceId,
    queryFn: ({ signal }) => crewTaskService.resultPhoto(projectId, photo!, false, signal),
    retry: false, gcTime: 0, meta: { image: true },
  })
  const url = useBlobUrl(image.isError ? undefined : image.data)
  if (!photo?.fileId || !photo.sourceId) return <p>Chưa có ảnh hiện trường.</p>
  if (image.isError || broken) return <p role="alert">Không tải được ảnh hiện trường. <button className="btn"
    onClick={() => { setBroken(false); void image.refetch() }}>Thử lại</button></p>
  return url ? <img src={url} onError={() => setBroken(true)} alt={'Ảnh hiện trường ' + (item.defectCode || item.typeName || '')} />
    : <p role="status">Đang tải ảnh…</p>
}

export default function PmDefects() {
  return <DefectGalleryPage supervisor={false} />
}

export function DefectGalleryPage({ supervisor }: { supervisor: boolean }) {
  const [params] = useSearchParams()
  const session = useAuthStore(useShallow(selectPm12Session))
  const allowed = session?.[2] === (supervisor ? RoleCode.SUPERVISOR : RoleCode.PROJECT_MANAGER)
  const catalog = useQuery({
    ...projectCatalogQuery(session?.[0] ?? -1, session?.[1], session?.[2]), enabled: allowed,
  })
  if (!allowed) return null
  const project = params.get('projectId')?.toLowerCase()
  const active = catalog.data?.find(row => row.id.toLowerCase() === project)
  return <div className="office-projects-ui pm-defects">
    {active && !catalog.isError
      ? <Gallery key={JSON.stringify([...session, active.id])} projectId={active.id.toLowerCase()} session={session} />
      : <><header className="page-head"><h1>Kho lỗi</h1></header>
        <div className="office-panel pad" role="status">
          {!project || project === 'all' ? 'Chọn dự án trên thanh đầu trang.' : catalog.isPending ? 'Đang tải phạm vi dự án…'
            : catalog.isError ? <>Chưa đọc được phạm vi dự án. <button className="btn" onClick={() => void catalog.refetch()}>Thử lại</button></>
            : 'Dự án nằm ngoài phạm vi được cấp.'}
        </div></>}
  </div>
}

function Gallery({ projectId, session }: Scope) {
  const [params, setParams] = useSearchParams()
  const base = session[2] === RoleCode.SUPERVISOR ? '/sup' : '/pm'
  const input = defectRequest(projectId, params)
  const defects = useInfiniteQuery(pm12InfiniteQueryOptions(session, 'SearchOperationsDefects', input))
  const routes = useInfiniteQuery(pm12InfiniteQueryOptions(session, 'SearchOperationsRoutes', { projectId, limit: 25 }))
  const names = new Map<string, string>()
  if (!routes.isError) for (const page of routes.data?.pages ?? []) {
    for (const route of page.items ?? []) {
      if (route.routeId && route.projectId?.toLowerCase() === projectId) {
        const sections = route.sections?.map(section => section.name || section.code).filter(Boolean)
        names.set(route.routeId.toLowerCase(), route.routeName || [...new Set(sections)].join(' · ') || 'Chưa có tên tuyến')
      }
    }
  }
  const routeNames = (item: DefectRecord) => item.routeIds?.map(id => names.get(id.toLowerCase()) || 'Chưa có tên tuyến').join(' · ')
  const records = projectDefects(projectId, defects.isError ? [] : defects.data?.pages.flatMap(page => page.items ?? []) ?? [])
  const id = params.get('defectId')?.toLowerCase()
  const selected = id && records.get(id)
  const list = new URLSearchParams(params)
  list.delete('defectId')
  const back = <Link className="btn ghost" to={'?' + list}><ArrowLeft size={15} /> Về kho lỗi</Link>
  const map = <Link className="btn" to={base + '/map?' + params}><MapPin size={15} />{id ? 'Xem vị trí trên bản đồ' : 'Bản đồ và mật độ'}</Link>
  const more = defects.hasNextPage && <button className="btn" disabled={defects.isFetching}
    onClick={() => void defects.fetchNextPage()}>Tải thêm lỗi</button>
  const routeNotice = routes.isError ? <p role="alert">Chưa tải được tên tuyến. <button className="btn"
    onClick={() => void routes.refetch()}>Thử lại</button></p> : routes.hasNextPage && <button className="btn"
      disabled={routes.isFetching} onClick={() => void routes.fetchNextPage()}>Tải thêm tuyến</button>
  const notice = defects.isError ? <p role="alert" className="office-panel pad">Không tải được hồ sơ lỗi. <button className="btn"
    onClick={() => void defects.refetch()}>Thử lại</button></p>
    : defects.isPending || defects.isFetchingNextPage ? <p role="status">Đang tải hồ sơ lỗi…</p> : null

  if (id && !selected) return <div className="office-panel pad">{back}
    {notice || <p role="status">{defects.hasNextPage ? <>Hồ sơ chưa có trong các trang đã tải. {more}</> : 'Không tìm thấy lỗi trong phạm vi đã chọn.'}</p>}
  </div>
  if (selected) {
    const { coordinates, defectCode, typeCode, typeName, status } = selected
    const located = isMapPosition(coordinates)
    return <>
      <header className="page-head"><div>{back}<h1>{typeName || typeCode || 'Hư hỏng'}</h1>
        <div className="office-line"><span className="mono">{defectCode}</span><Severity value={selected.severity} /></div>
      </div>{located && map}</header>
      <div className="geo-layout">
        <section className="office-panel defect-photo">
          <div className="section-head"><h2>Ảnh hiện trường</h2><span className="mono">{defectCode}</span></div>
          <Photo key={JSON.stringify([id, selected.previewEvidence])} projectId={projectId} session={session} item={selected} />
        </section>
        <section className="office-panel pad geo-side"><h2>Thông tin hư hỏng</h2>
          <dl className="defect-facts">
            <div><dt>Tuyến</dt><dd>{routeNames(selected) || 'Chưa có thông tin tuyến'}</dd></div>
            {status && <div><dt>Trạng thái</dt><dd>{statusLabel(status)}</dd></div>}
            {located && <div><dt>Tọa độ (vĩ độ, kinh độ)</dt><dd className="mono">{coordinates[1]}, {coordinates[0]}</dd></div>}
          </dl>
          {routeNotice}
          <Link className="btn" to={base + '/projects/' + encodeURIComponent(projectId) + '/alignment'}
            state={{ mapProjectId: projectId, mapSearch: '?' + params, mapDefects: true }}><Route size={15} /> Xem tim tuyến</Link>
          {base === '/pm' && <Link className="btn" to={'/pm/defects/' + encodeURIComponent(selected.defectId) + '/verify?' + new URLSearchParams({ projectId })}
            state={{ from: '/pm/defects?' + params }}>Hồ sơ xác minh <ArrowUpRight size={15} /></Link>}
        </section>
      </div>
    </>
  }

  const clear = () => setParams({ projectId })
  return <>
    <header className="page-head"><div><h1>Kho lỗi</h1><p>Ảnh và hồ sơ hư hỏng đã xác nhận</p></div>{map}</header>
    <form className="office-panel pad defect-tools" key={params.toString()} onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      for (const key of ['defectSearch', 'severity', ...(base === '/sup' ? ['sort'] : [])]) {
        const value = String(data.get(key) || '').trim()
        if (value) list.set(key, value)
        else list.delete(key)
      }
      setParams(list)
    }}>
      <label>Tìm hồ sơ lỗi<input name="defectSearch" type="search" maxLength={255} defaultValue={input.search}
        placeholder="Mã lỗi, loại hư hỏng hoặc đoạn đường…" /></label>
      <label>Mức độ<select name="severity" defaultValue={input.severity ?? ''}>
        <option value="">Tất cả</option>
        {Object.entries(levels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {base === '/sup' && <label>Sắp xếp<select name="sort" defaultValue={input.sort}>
        <option value="codeAsc">Mã tăng dần</option>
        <option value="codeDesc">Mã giảm dần</option>
        <option value="severityAsc">Mức độ tăng dần</option>
        <option value="severityDesc">Mức độ giảm dần</option>
        {input.routeId && <>
          <option value="fromMAsc">Lý trình tăng dần</option>
          <option value="fromMDesc">Lý trình giảm dần</option>
        </>}
      </select></label>}
      <button className="btn" type="submit">Tìm lỗi</button>
      <output aria-live="polite">{records.size} lỗi đã tải</output>
    </form>
    <div className="office-line">
      {input.routeId && <span>{names.get(input.routeId.toLowerCase()) || 'Chưa có tên tuyến'}</span>}
      {input.roadSectionId && <span>Đoạn {input.roadSectionId}</span>}
      {input.typeCode && <span>{input.typeCode}</span>}
      {input.status && <span>{statusLabel(input.status)}</span>}
      {(input.search || input.severity || input.routeId || input.roadSectionId || input.typeCode || input.status || input.sort !== 'codeAsc') &&
        <button className="btn ghost" onClick={clear}>Xóa bộ lọc</button>}
      {routeNotice}
    </div>
    <div className="defect-gallery">
      {!!records.size && <span className="defect-sequence-heading">STT</span>}
      {[...records.values()].map((item, index) => {
        const detail = new URLSearchParams(list)
        detail.set('defectId', item.defectId)
        const title = item.typeName || item.typeCode || 'Hư hỏng'
        return <article className="office-panel defect-card" key={item.defectId}>
          <span className="pm-stt">{index + 1}</span>
          <div className="defect-cover"><CrewPreview projectId={projectId} evidence={item.previewEvidence} /><Severity value={item.severity} /></div>
          <div className="defect-card-text">
            <div className="mono">{item.defectCode}</div><h2>{title}</h2>
            {!!item.routeIds?.length && <small><Route />{routeNames(item)}</small>}
          </div>
          <div className="defect-card-footer"><small>{item.status && statusLabel(item.status)}</small>
            <Link className="btn ghost" to={'?' + detail} aria-label={['Chi tiết', item.defectCode, title].filter(Boolean).join(' ')}>
              Chi tiết <ArrowUpRight size={15} /></Link>
          </div>
        </article>
      })}
      {notice || (!records.size && <p role="status" className="office-panel pad">{input.search || input.severity || input.routeId || input.roadSectionId || input.typeCode || input.status ? 'Không tìm thấy lỗi phù hợp.' : 'Dự án chưa có điểm lỗi đã xác nhận.'}</p>)}
      {more}
    </div>
  </>
}
