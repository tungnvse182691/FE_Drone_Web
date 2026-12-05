import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { projectService } from '../../api/services/projectService'
import { projectReportingService, type TimelineItem } from '../../api/services/projectReportingService'
import { exportError } from '../../api/services/projectExportService'
import { Empty, Feedback, KV, Loading, PanelButton, PanelShell, Pill } from '../../components/ui/PanelKit'
import { PageHeader } from '../../components/ui/PageHeader'
import { PageSubView } from '../../components/ui/PageSubView'
import { SkeletonLayout } from '../../components/ui/StateBlocks'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgSearchField, RgSelect } from '../../components/ui/FormControls'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { ProjectAuditTrail } from './audit-trail/ProjectAuditTrail'

type Win = '24h' | '7d' | '30d' | 'all'
interface Row extends TimelineItem { projectId: string; projectName: string }

/**
 * Nhật ký hoạt động = GET /projects/{p}/reports/timeline (ReportingTimelinePageDto: eventId, occurredAt, actorDisplay, action, summary, source{type,id,version}).
 * BE không có API nhật ký kiểm toán riêng, không trả vai trò/lý do/trạng thái trước-sau/ảnh và không có API xuất riêng → màn chỉ hiển thị các trường BE trả.
 */
const LegacyAuditTrail: React.FC = () => {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const scopeLabel = user?.role === RoleCode.SUPERVISOR ? 'Toàn bộ dự án' : 'Dự án thuộc phạm vi PM'
  const [projects, setProjects] = useState<Array<{ id: string; name: string; code: string }>>([])
  const [projectId, setProjectId] = useState('all')
  const [win, setWin] = useState<Win>('30d')
  const [keyword, setKeyword] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notes, setNotes] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    setProjects([])
    setRows([])
    setSelectedId('')
  }, [authEpoch])

  const load = useCallback(async (signal: AbortSignal) => {
    const current = () => !signal.aborted && useAuthStore.getState().authEpoch === authEpoch
    setLoading(true); setError(''); setNotes([]); setRows([]); setSelectedId('')
    try {
      const all = await projectService.fetchProjectCatalog(signal)
      if (!current()) return
      setProjects(all.map(({ id, name, code }) => ({ id, name, code })))
      const targets = all.filter((p) => projectId === 'all' || p.id === projectId)
      const hours = win === '24h' ? 24 : win === '7d' ? 168 : win === '30d' ? 720 : 0
      const filters = hours ? { from: new Date(Date.now() - hours * 3600000).toISOString(), to: new Date().toISOString() } : {}
      const out: Row[] = []
      const warn: string[] = []
      const results = await Promise.allSettled(targets.map((p) => projectReportingService.timeline(p.id, filters, signal)))
      results.forEach((r, i) => {
        if (r.status === 'rejected') { warn.push(`${targets[i].code}: ${exportError(r.reason)}`); return }
        if (r.value.availability.availability !== 'AVAILABLE') warn.push(`${targets[i].code}: nguồn ${r.value.availability.availability}${r.value.availability.reasonCodes.length ? ` (${r.value.availability.reasonCodes.join(', ')})` : ''}`)
        for (const it of r.value.items) out.push({ ...it, projectId: targets[i].id, projectName: targets[i].name })
      })
      out.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
      if (!current()) return
      setRows(out); setNotes(warn)
    } catch (e) { if (current()) { setProjects([]); setRows([]); setError(exportError(e)) } } finally { if (current()) setLoading(false) }
  }, [authEpoch, projectId, win])
  useEffect(() => { const c = new AbortController(); void load(c.signal); return () => c.abort() }, [load, reload, authEpoch])

  const filtered = useMemo(() => {
    const k = keyword.trim().toLowerCase()
    return k ? rows.filter((r) => [r.summary, r.action, r.actorDisplay, r.source.type, r.projectName].some((v) => (v || '').toLowerCase().includes(k))) : rows
  }, [rows, keyword])
  const selected = filtered.find((r) => r.eventId === selectedId) || null

  return (
    <div className="space-y-4 pb-10" data-testid="audit-trail">
      <PageHeader
        breadcrumbs={[
          { label: 'Trang chủ', to: user?.role === RoleCode.SUPERVISOR ? '/sup/dashboard' : '/pm/dashboard' },
          { label: 'Nhật ký hoạt động' }
        ]}
        title="Nhật ký hoạt động"
        subtitle={`${scopeLabel} · Nguồn lịch sử báo cáo từ máy chủ`}
      />
      {selected ? (
        <PageSubView
          breadcrumbs={[
            { label: 'Nhật ký hoạt động', onClick: () => setSelectedId('') },
            { label: selected.action }
          ]}
          title={`Chi tiết sự kiện · ${selected.action}`}
          subtitle={selected.projectName}
          backLabel="Quay lại nhật ký hoạt động"
          onBack={() => setSelectedId('')}
          actions={<CopyButton value={selected.eventId} label="Sao chép mã sự kiện" />}
        >
          <PanelShell icon="info" title="Thông tin sự kiện nghiệp vụ">
            <KV items={[
              { k: 'Mã sự kiện', v: selected.eventId, mono: true },
              { k: 'Dự án', v: selected.projectName },
              { k: 'Thời điểm', v: new Date(selected.occurredAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) },
              { k: 'Người thực hiện', v: selected.actorDisplay || 'Máy chủ không trả tên' },
              { k: 'Hành động', v: selected.action, mono: true },
              { k: 'Mô tả', v: selected.summary },
              { k: 'Nguồn', v: `${selected.source.type} · ${selected.source.id}`, mono: true },
              { k: 'Phiên bản nguồn', v: selected.source.version, mono: true },
            ]} />
          </PanelShell>
        </PageSubView>
      ) : (
        <PanelShell
          icon="history"
          title="Sự kiện nghiệp vụ"
          subtitle="Chỉ hiển thị các trường máy chủ trả về"
          actions={<ArcButton type="button" variant="secondary" size="sm" onClick={() => setReload((n) => n + 1)} disabled={loading}>Tải lại</ArcButton>}
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-[12rem]">
              <RgSelect
                hideLabel
                label="Dự án"
                value={projectId}
                onValueChange={(value) => { setProjectId(value); setSelectedId('') }}
                options={[
                  { value: 'all', label: 'Tất cả dự án' },
                  ...projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` })),
                ]}
              />
            </div>
            <div className="min-w-[10rem]">
              <RgSelect
                hideLabel
                label="Khoảng thời gian"
                value={win}
                onValueChange={(value) => { setWin(value as Win); setSelectedId('') }}
                options={[
                  { value: '24h', label: '24 giờ qua' },
                  { value: '7d', label: '7 ngày qua' },
                  { value: '30d', label: '30 ngày qua' },
                  { value: 'all', label: 'Toàn bộ' },
                ]}
              />
            </div>
            <RgSearchField
              aria-label="Tìm trong sự kiện"
              placeholder="Tìm theo mô tả, hành động, người thực hiện"
              value={keyword}
              onValueChange={setKeyword}
              className="w-64 max-w-full"
            />
          </div>
          <Feedback error={error} />
          {notes.length > 0 && <div className="rg-alert rg-alert-warn"><p className="min-w-0 break-words">{notes.join(' · ')}</p></div>}
          {loading && <SkeletonLayout variant="table" />}
          {!loading && !error && filtered.length === 0 && <Empty icon="history">Không có sự kiện trong phạm vi đã chọn.</Empty>}
          {filtered.length > 0 && (
            <div className="rg-table-wrap overflow-x-auto">
              <table className="rg-table w-full text-xs text-left">
                <thead>
                  <tr>
                    <th className="w-12 text-center">STT</th>
                    <th>Thời điểm</th>
                    <th>Dự án</th>
                    <th>Người thực hiện</th>
                    <th>Hành động</th>
                    <th>Mô tả</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r, idx) => (
                    <tr key={`${r.projectId}:${r.eventId}`} onClick={() => setSelectedId(r.eventId)} className="cursor-pointer">
                      <td className="text-center font-mono text-xs opacity-70">{idx + 1}</td>
                      <td className="whitespace-nowrap font-mono">{new Date(r.occurredAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</td>
                      <td>{r.projectName}</td>
                      <td>{r.actorDisplay || 'Máy chủ không trả tên'}</td>
                      <td><Pill tone="neutral">{r.action}</Pill></td>
                      <td className="max-w-xs truncate" title={r.summary}>{r.summary}</td>
                      <td className="text-right">
                        <ArcButton type="button" variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); setSelectedId(r.eventId) }}>
                          Chi tiết
                        </ArcButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PanelShell>
      )}
    </div>
  )
}

export function AuditTrail() {
  const { pathname } = useLocation()
  return /^\/(pm|sup)\/audit-trail\/?$/i.test(pathname) ? <ProjectAuditTrail /> : <LegacyAuditTrail />
}

export default AuditTrail
