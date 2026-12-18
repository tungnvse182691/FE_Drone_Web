import { Archive, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { retentionService } from '../../api/services/retentionService'
import { RgSearchField } from '../../components/ui/FormControls'
import { Empty, PanelButton, Pill } from '../../components/ui/PanelKit'
import type { LegalHoldProject } from '../../types/domain'
import { warrantyStatus } from '../../pages/(sup)/system-control/warrantyStatus'
import { adminDate, adminSearch } from './adminPresentation'

function statusOf(project: LegalHoldProject) {
  if (project.is_legal_hold) return 'hold'
  if (project.hold_read_error || !project.active_holds) return 'unknown'
  return 'clear'
}

const statuses = { hold: 'Đang phong tỏa', clear: 'Không có lệnh hiệu lực', unknown: 'Chưa xác định' }

export function ArchiveList({ projects, scoped, isSupervisor, onDetail, onHold }: {
  projects: LegalHoldProject[]
  scoped: boolean
  isSupervisor: boolean
  onDetail: (project: LegalHoldProject) => void
  onHold: (project: LegalHoldProject, create?: boolean) => void
}) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [warrantyBefore, setWarrantyBefore] = useState('')
  const query = adminSearch(search)
  const rows = projects.filter(project => {
    const hold = statusOf(project)
    const name = adminSearch([project.project_name, project.project_code, statuses[hold]].join(' '))
    const warranty = project.warranty_end_iso?.slice(0, 10)
    return name.includes(query) && (!status || hold === status) &&
      (!warrantyBefore || (warranty && warranty <= warrantyBefore))
  })

  return <section className="lane-panel office-archive" aria-labelledby="lane-archive-title">
    <header className="lane-section-head"><h2 id="lane-archive-title">Hồ sơ lưu trữ</h2></header>
    <div className="sup-admin-filter">
      <RgSearchField label="Tìm hồ sơ lưu trữ" placeholder="Tìm theo tên, mã hoặc trạng thái"
        value={search} onValueChange={setSearch} />
      <label>Trạng thái<select value={status} onChange={event => setStatus(event.target.value)}>
        <option value="">Tất cả</option>
        {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Bảo hành kết thúc trước hoặc vào ngày<input type="date" value={warrantyBefore}
        onChange={event => setWarrantyBefore(event.target.value)} /></label>
      <PanelButton disabled={!search && !status && !warrantyBefore} onClick={() => {
        setSearch('')
        setStatus('')
        setWarrantyBefore('')
      }}>Xóa lọc</PanelButton>
    </div>
    {rows.length ? rows.map((project, index) => {
      const hold = statusOf(project)
      let pending = false
      if (isSupervisor) {
        try { pending = !!retentionService.pendingLegalHold(project.project_id) } catch { pending = true }
      }
      return <details key={project.project_id}>
        <summary>
          <span className="pm-stt" aria-label={`STT ${index + 1}`}>{index + 1}</span>
          <span className="ico-box"><Archive size={18} aria-hidden="true" /></span>
          <span>
            <strong>{project.project_name}</strong>
            <small>
              {project.project_code && <span className="lane-code">{project.project_code}</span>}
              {project.warranty_end_iso && <time dateTime={project.warranty_end_iso}>Bảo hành đến {adminDate(project.warranty_end_iso)}</time>}
            </small>
          </span>
          <Pill tone={hold === 'hold' ? 'bad' : hold === 'clear' ? 'neutral' : 'warn'}>{statuses[hold]}</Pill>
          <ChevronDown className="lane-chevron" size={16} aria-hidden="true" />
        </summary>
        <div className="office-archive-details">
          <div>
            <p>{warrantyStatus(project.warranty_end_iso)}</p>
            {project.active_holds?.map(entry => <p key={entry.id}>
              <time dateTime={entry.createdAt}>{adminDate(entry.createdAt, true)}</time> · {entry.reason}
            </p>)}
            {project.hold_read_error && <p role="alert">Có lệnh phong tỏa chưa đọc được.</p>}
          </div>
          <div className="lane-actions">
            <PanelButton aria-haspopup="dialog" onClick={() => onDetail(project)}>Xem hồ sơ</PanelButton>
            {isSupervisor && (pending || hold !== 'unknown') && <PanelButton aria-haspopup="dialog" onClick={() => onHold(project)}>
              {pending ? 'Đối chiếu yêu cầu' : hold === 'hold' ? 'Giải tỏa lệnh' : 'Thiết lập phong tỏa'}
            </PanelButton>}
            {isSupervisor && !pending && hold === 'hold' && <PanelButton aria-haspopup="dialog" onClick={() => onHold(project, true)}>Thêm lệnh</PanelButton>}
          </div>
        </div>
      </details>
    }) : <Empty>{query || status || warrantyBefore || scoped ? 'Không có hồ sơ phù hợp.' : 'Chưa có hồ sơ lưu trữ.'}</Empty>}
  </section>
}
