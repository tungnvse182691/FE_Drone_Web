import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { projectReportingService, type TimelineItem } from '../../api/services/projectReportingService'
import { mapConcurrent } from '../../utils/mapConcurrent'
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
  const [projectId, setProjectId] = useState('all')
  const [win, setWin] = useState<Win>('30d')
  const [keyword, setKeyword] = useState('')
  const [selectedId, setSelectedId] = useState('')

  const catalogQuery = useQuery({
    ...projectCatalogQuery(authEpoch, user?.id, user?.role),
    enabled: !!user?.id,
  })
  const projects = useMemo(
    () => (catalogQuery.data ?? []).map(({ id, name, code }) => ({ id, name, code })),
    [catalogQuery.data],
  )
  const projectIdsKey = useMemo(() => projects.map((p) => p.id).sort(), [projects])

  const timelineQuery = useQuery({
    queryKey: ['audit-trail-timeline', authEpoch, user?.id, user?.role, projectId, win, projectIdsKey] as const,
    enabled: !!user?.id && !!catalogQuery.data,
    queryFn: async ({ signal }) => {
      const targets = projects.filter((p) => projectId === 'all' || p.id === projectId)
      const hours = win === '24h' ? 24 : win === '7d' ? 168 : win === '30d' ? 720 : 0
      const filters = hours
        ? { from: new Date(Date.now() - hours * 3600000).toISOString(), to: new Date().toISOString() }
        : {}
      const out: Row[] = []
      const warn: string[] = []
      await mapConcurrent(
        targets,
        3,
        async (p) => {
          try {
            const val = await projectReportingService.timeline(p.id, filters, signal)
            if (val.availability.availability !== 'AVAILABLE') {
              warn.push(
                `${p.code}: nguồn ${val.availability.availability}${
                  val.availability.reasonCodes.length ? ` (${val.availability.reasonCodes.join(', ')})` : ''
                }`,
              )
            }
            for (const it of val.items) {
              out.push({ ...it, projectId: p.id, projectName: p.name })
            }
          } catch (reason) {
            if (signal?.aborted) throw reason
            warn.push(`${p.code}: ${exportError(reason)}`)
          }
        },
        signal,
      )
      out.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
      return { rows: out, notes: warn }
    },
  })

  const rows = timelineQuery.data?.rows ?? []
  const notes = timelineQuery.data?.notes ?? []
  const loading = catalogQuery.isPending || timelineQuery.isPending
  const error = catalogQuery.isError
    ? exportError(catalogQuery.error)
    : timelineQuery.isError
    ? exportError(timelineQuery.error)
    : ''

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
          actions={<ArcButton type="button" variant="secondary" size="sm" onClick={() => { void catalogQuery.refetch(); void timelineQuery.refetch() }} disabled={loading || timelineQuery.isFetching}>Tải lại</ArcButton>}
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
                      <td className="whitespace-nowrap font-mono tabular-nums text-[var(--text-secondary)]">{new Date(r.occurredAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</td>
                      <td className="max-w-[180px] truncate text-[var(--foreground)]" title={r.projectName}>{r.projectName}</td>
                      <td className="max-w-[180px] truncate text-[var(--foreground)]" title={r.actorDisplay || 'Máy chủ không trả tên'}>{r.actorDisplay || 'Máy chủ không trả tên'}</td>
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
