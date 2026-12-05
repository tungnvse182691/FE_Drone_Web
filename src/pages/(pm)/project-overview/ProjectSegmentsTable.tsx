import React, { useState } from 'react'
import { ChevronRight, Eye, GitBranch, Map as MapIcon, Plus } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { ButtonGroup } from '@/components/arc/button-group/button-group'
import { EmptyState, ErrorState } from '../../../components/ui/StateBlocks'
import { TableCellTitle } from '../../../components/ui/DataTable'
import { displayKm } from '../../../utils/projectDistanceDisplay'
import { formatQuantity } from '../../../utils/formatQuantity'
import { Segment } from './types'

interface ProjectSegmentsTableProps {
  hasRoutes?: boolean
  readError?: string
  canSetup?: boolean
  serverReadOnly?: boolean
  projectId: string
  segments: Segment[]
  branches?: any[]
  mainlineLengthKm?: number
  branchesLengthKm?: number
  basePath: string
  onNavigate: (path: string) => void
  onViewSegment: (code: string) => void
  activeTab?: 'MAINLINE' | 'BRANCHES'
  onTabChange?: (tab: 'MAINLINE' | 'BRANCHES') => void
}

export const ProjectSegmentsTable: React.FC<ProjectSegmentsTableProps> = ({
  hasRoutes = false,
  readError = '',
  canSetup = false,
  serverReadOnly = false,
  projectId,
  segments,
  branches = [],
  mainlineLengthKm = 0,
  branchesLengthKm = 0,
  basePath,
  onNavigate,
  onViewSegment,
  activeTab: controlledTab,
  onTabChange,
}) => {
  const [internalTab, setInternalTab] = useState<'MAINLINE' | 'BRANCHES'>('MAINLINE')
  const currentTab = controlledTab !== undefined ? controlledTab : internalTab

  const handleTabSwitch = (tab: 'MAINLINE' | 'BRANCHES') => {
    if (onTabChange) onTabChange(tab)
    else setInternalTab(tab)
  }

  const branchesSegmentsCount = branches.reduce(
    (acc, b) => acc + (b.segments && Array.isArray(b.segments) && b.segments.length > 0 ? b.segments.length : 1),
    0,
  )

  return (
    <div className="rg-holo-card p-5 overflow-hidden flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--rg-border)]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#f97316]/12 border border-[#f97316]/30 text-[#f97316] flex items-center justify-center">
            <GitBranch className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-[var(--rg-text)] font-display">
            Hình học tuyến &amp; Phân đoạn công trình
          </h2>
        </div>

        <ArcButton
          variant="ghost"
          size="sm"
          onClick={() => onNavigate(`${basePath}/projects/${projectId}/alignment`)}
        >
          <span>Xem bản đồ GIS phân đoạn</span>
          <ChevronRight className="w-4 h-4" />
        </ArcButton>
      </div>

      {serverReadOnly ? (
        readError ? (
          <ErrorState message={readError} />
        ) : !segments.length ? (
          <EmptyState
            embedded
            title={hasRoutes ? 'PM chưa công bố phân đoạn' : 'Chưa có tim tuyến hiện hành'}
            action={
              !hasRoutes && canSetup ? (
                <ArcButton
                  variant="primary"
                  size="sm"
                  onClick={() => onNavigate(`${basePath}/projects/${projectId}/alignment`)}
                >
                  Thiết lập tim tuyến
                </ArcButton>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[var(--rg-border)]">
            <table className="rg-table text-left">
              <thead>
                <tr>
                  <th className="w-14 text-center">STT</th>
                  <th>Tuyến / Phân đoạn ({segments.length})</th>
                  <th>Chiều dài</th>
                  <th>Loại tuyến</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {segments.map((row, idx) => (
                  <tr key={row.code}>
                    <td className="rg-stt-cell">{idx + 1}</td>
                    <td>
                      <TableCellTitle title={row.label} meta={row.stationing} />
                    </td>
                    <td className="font-mono font-semibold text-xs text-[var(--rg-text)]">
                      {displayKm(row.length_km)}
                    </td>
                    <td className="text-xs text-[var(--rg-text-secondary)]">
                      {row.routeKind === 'MAIN'
                        ? 'Tuyến chính'
                        : row.routeKind === 'BRANCH'
                        ? 'Tuyến phụ'
                        : 'Chưa phân loại'}
                    </td>
                    <td className="text-right">
                      <ArcButton
                        variant="secondary"
                        size="sm"
                        onClick={() => onViewSegment(row.code)}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Xem</span>
                      </ArcButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 pb-1">
            <ButtonGroup
              label="Chọn loại tuyến"
              size="sm"
              collapseLabels={false}
              items={[
                {
                  id: 'mainline',
                  label: 'Tuyến chính',
                  content: (
                    <span className={currentTab === 'MAINLINE' ? 'text-[#f97316] font-bold' : ''}>
                      Tuyến chính ({segments.length} đoạn ·{' '}
                      {Number.isFinite(mainlineLengthKm)
                        ? displayKm(mainlineLengthKm!)
                        : 'Chưa phân loại'}
                      )
                    </span>
                  ),
                  onSelect: () => handleTabSwitch('MAINLINE'),
                },
                {
                  id: 'branches',
                  label: 'Tuyến phụ',
                  content: (
                    <span className={currentTab === 'BRANCHES' ? 'text-[#f97316] font-bold' : ''}>
                      Tuyến phụ (
                      {branches.length > 0
                        ? `${branches.length} nhánh · ${branchesSegmentsCount} đoạn · ${displayKm(branchesLengthKm!)}`
                        : '0 nhánh'}
                      )
                    </span>
                  ),
                  onSelect: () => handleTabSwitch('BRANCHES'),
                },
              ]}
            />
          </div>

          {currentTab === 'MAINLINE' && (
            <>
              {segments.length === 0 ? (
                <EmptyState
                  embedded
                  title="Chưa có phân đoạn lý trình trên tuyến chính"
                  description="Kỹ sư PM cần nạp tọa độ GPX/KML và thiết lập tim tuyến để sinh các phân đoạn quản lý."
                  action={
                    <ArcButton
                      variant="primary"
                      size="sm"
                      onClick={() => onNavigate(`${basePath}/projects/${projectId}/alignment`)}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thiết lập tim tuyến</span>
                    </ArcButton>
                  }
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[var(--rg-border)]">
                  <table className="rg-table text-left">
                    <thead>
                      <tr>
                        <th className="w-14 text-center">STT</th>
                        <th>Mã đoạn &amp; phạm vi lý trình</th>
                        <th>Chiều dài</th>
                        <th>Tình trạng mặt đường</th>
                        <th className="text-center">Khiếm khuyết mở</th>
                        <th className="text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {segments.map((seg, idx) => (
                        <tr key={seg.code}>
                          <td className="rg-stt-cell">{idx + 1}</td>
                          <td>
                            <TableCellTitle title={seg.code} meta={seg.stationing} />
                          </td>
                          <td className="font-mono font-semibold text-xs text-[var(--rg-text)]">
                            {Number.isFinite(seg.length_km) ? displayKm(seg.length_km) : '—'}
                          </td>
                          <td>
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                seg.status_type === 'GOOD'
                                  ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35'
                                  : seg.status_type === 'WARNING'
                                  ? 'bg-rose-500/15 text-rose-500 border-rose-500/35'
                                  : seg.status_type === 'REPAIRING'
                                  ? 'bg-amber-500/15 text-amber-500 border-amber-500/35'
                                  : 'bg-[var(--rg-surface-subtle)] text-[var(--rg-text-secondary)] border-[var(--rg-border)]'
                              }`}
                            >
                              {seg.status_label}
                            </span>
                          </td>
                          <td className="text-center">
                            {seg.defects_count > 0 ? (
                              <span className="font-mono font-bold text-rose-500 bg-rose-500/15 px-2.5 py-0.5 rounded-full border border-rose-500/35 text-xs">
                                {seg.open_defects}
                              </span>
                            ) : (
                              <span className="text-[var(--rg-text-muted)] font-mono text-xs">
                                0 điểm
                              </span>
                            )}
                          </td>
                          <td className="text-right">
                            <ArcButton
                              variant="secondary"
                              size="sm"
                              onClick={() => onViewSegment(seg.code)}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Xem</span>
                            </ArcButton>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {currentTab === 'BRANCHES' && (
            <>
              {branches.length === 0 ? (
                <EmptyState
                  embedded
                  title="Dự án chưa có tuyến phụ (nhánh rẽ)"
                  description="Vào màn hình thiết lập tim tuyến để bổ sung nhánh kết nối hoặc đường gom."
                  action={
                    <ArcButton
                      variant="primary"
                      size="sm"
                      onClick={() => onNavigate(`${basePath}/projects/${projectId}/alignment`)}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm tuyến nhánh phụ</span>
                    </ArcButton>
                  }
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[var(--rg-border)]">
                  <table className="rg-table text-left">
                    <thead>
                      <tr>
                        <th className="w-14 text-center">STT</th>
                        <th>Tên tuyến nhánh</th>
                        <th>Điểm tách nhánh</th>
                        <th>Chiều dài</th>
                        <th>Quy mô mặt cắt</th>
                        <th className="text-center">Phân đoạn</th>
                        <th className="text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {branches.map((b: any, idx: number) => {
                        const bLen = b.lengthKm
                        const divergeKmText =
                          b.divergeStationKm !== undefined
                            ? `${b.divergeStationKm.toLocaleString('vi-VN', { minimumFractionDigits: 5, maximumFractionDigits: 5, useGrouping: false })} km`
                            : 'Chưa có lý trình nút giao'
                        const sideText =
                          b.divergeSide === 'LEFT'
                            ? 'Bên Trái'
                            : b.divergeSide === 'RIGHT'
                            ? 'Bên Phải'
                            : 'Chưa rõ hướng'

                        return (
                          <tr key={b.id || b.code}>
                            <td className="rg-stt-cell">{idx + 1}</td>
                            <td>
                              <TableCellTitle title={b.name} meta={b.code} />
                            </td>
                            <td className="font-mono text-xs text-[var(--rg-text-secondary)]">
                              <span>{divergeKmText}</span>
                              <span className="ml-1 text-[11px] text-[var(--rg-text-muted)]">
                                ({sideText})
                              </span>
                            </td>
                            <td className="font-mono font-bold text-xs text-[var(--rg-text)]">
                              {Number.isFinite(bLen)
                                ? bLen >= 1
                                  ? displayKm(bLen)
                                  : `${formatQuantity(bLen * 1000)} m`
                                : '—'}
                            </td>
                            <td className="text-xs text-[var(--rg-text-secondary)]">
                              <div className="font-semibold text-[var(--rg-text)]">
                                Rộng {Number.isFinite(b.roadWidthM) ? `${b.roadWidthM} m` : '—'} ·{' '}
                                {Number.isFinite(b.laneCount) ? `${b.laneCount} làn` : '—'}
                              </div>
                              <div className="text-[11px] text-[var(--rg-text-muted)] font-mono">
                                {b.surfaceMaterial || 'Chưa có vật liệu'}
                              </div>
                            </td>
                            <td className="text-center font-mono font-semibold text-xs text-[var(--rg-text)]">
                              {b.segments && b.segments.length > 0 ? `${b.segments.length} đoạn` : '—'}
                            </td>
                            <td className="text-right">
                              <ArcButton
                                variant="secondary"
                                size="sm"
                                onClick={() => onNavigate(`${basePath}/projects/${projectId}/alignment`)}
                              >
                                <MapIcon className="w-3.5 h-3.5" />
                                <span>Bản đồ</span>
                              </ArcButton>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
