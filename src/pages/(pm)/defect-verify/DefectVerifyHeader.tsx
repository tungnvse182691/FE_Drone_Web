import React from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { StatusBadge } from '../../../components/ui/StatusBadge'
import { Defect } from '../../../types/domain'
import { Severity } from '../../../types/enums'
import { Icon } from '../../../components/ui/Icon'

interface DefectVerifyHeaderProps {
  defect: Defect
  title: string
  severity: Severity | ''
  viewMode: 'SINGLE' | 'TEMPORAL' | 'GIS_MAP'
  setViewMode: (mode: 'SINGLE' | 'TEMPORAL' | 'GIS_MAP') => void
  onBack: () => void
  availableItems?: Array<{ id: string; label: string }>
  basePath?: string
  isRecurrent?: boolean
  linkedPriorCode?: string | null
}

export const DefectVerifyHeader: React.FC<DefectVerifyHeaderProps> = ({
  defect,
  title,
  severity,
  viewMode,
  setViewMode,
  onBack,
  availableItems = [],
  basePath = '/pm',
  isRecurrent = false,
  linkedPriorCode = null
}) => {
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <header className="space-y-3 font-body">
      <div className="min-w-0 space-y-1.5">
        <button type="button" onClick={onBack} className="rg-row-title inline-flex items-center gap-1.5">
          <Icon name="arrow_back" size={16} />
          Quay lại danh sách
        </button>
        <div className="min-w-0">
          <h1 className="case-workspace-title">{title || 'Chi tiết hư hỏng'}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="break-all font-mono text-[var(--accent-ink)]">{defect.code}</span>
            <StatusBadge status={defect.status} />
            {severity && <StatusBadge status={severity} />}
            {defect.decision_kind === 'LINK_EXISTING' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)] shadow-2xs">
                <Icon name="link" size={14} className="text-[var(--accent-ink)]" />
                <span>
                  Đã gom vào hồ sơ cũ ({linkedPriorCode || (defect.linked_defect_id ? `#DEF-${defect.linked_defect_id.slice(0, 8).toUpperCase()}` : 'Khiếm khuyết')})
                </span>
              </span>
            )}
            {defect.decision_kind === 'KEEP_NEW' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs">
                <Icon name="check_circle" size={14} className="text-emerald-600" />
                <span>
                  Đã duyệt tạo mới {defect.linked_defect_id ? `(#DEF-${defect.linked_defect_id.slice(0, 8).toUpperCase()})` : ''}
                </span>
              </span>
            )}
            {defect.decision_kind === 'REJECT' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 shadow-2xs">
                <Icon name="cancel" size={14} className="text-rose-600" />
                <span>Đã từ chối (Báo sai)</span>
              </span>
            )}

            {/* Selector nhanh giữa các AI Candidate / Defect thực tế trong CSDL */}
            {availableItems.length > 0 && (
              <div className="flex min-w-0 max-w-full items-center gap-1.5 text-xs bg-[var(--surface-subtle)] px-3 py-1 rounded-full border border-[var(--border)]">
                <Icon name="swap_horiz" size={16} className="text-[var(--text-muted)]" />
                <span className="text-[var(--text-muted)] font-semibold">Hồ sơ CSDL:</span>
                <select
                  value={defect.id}
                  onChange={(e) =>
                    navigate(
                      `${basePath}/defects/${e.target.value}/${viewMode === 'TEMPORAL' ? 'verify-b' : 'verify-a'}`,
                      { state: location.state }
                    )
                  }
                  className="min-w-0 max-w-[280px] cursor-pointer truncate bg-transparent font-bold text-[var(--foreground)]"
                  aria-label="Chuyển hồ sơ hư hỏng"
                >
                  {availableItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Dự án: <span className="font-semibold text-[var(--text-secondary)]">{defect.project_name}</span>
            {Number.isFinite(defect.chainage_km) && <>
              {' '}• Lý trình:{' '}
              <strong className="text-[var(--foreground)] font-mono">
                {`Km ${Math.floor(defect.chainage_km)}+${String(Math.round((defect.chainage_km % 1) * 1000)).padStart(3, '0')}`}
              </strong>
            </>}
            {defect.fixture_version && (
              <>
                {' '}
                • Mô hình AI: <span className="font-mono font-semibold text-[var(--text-secondary)]">{defect.fixture_version}</span>
              </>
            )}
          </p>
        </div>
      </div>

      {/* Cột phải: View Mode Toggle */}
      <div role="group" aria-label="Bằng chứng và vị trí" className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-[11px] border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
        <button
          type="button"
          aria-pressed={viewMode === 'SINGLE'}
          onClick={() => {
            setViewMode('SINGLE')
            navigate(`${basePath}/defects/${defect.id}/verify-a${location.search}`, { replace: true, state: location.state })
          }}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${
            viewMode === 'SINGLE'
              ? 'bg-[var(--surface-raised)] text-[var(--foreground)] shadow-2xs border border-[var(--border)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
          }`}
        >
          <Icon name="layers" size={16} className={viewMode === 'SINGLE' ? 'text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'} />
          <span>Khung bao AI (Đơn kỳ)</span>
        </button>

        <button
          type="button"
          aria-pressed={viewMode === 'TEMPORAL'}
          onClick={() => {
            setViewMode('TEMPORAL')
            navigate(`${basePath}/defects/${defect.id}/verify-b${location.search}`, { replace: true, state: location.state })
          }}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${
            viewMode === 'TEMPORAL'
              ? 'bg-[var(--surface-raised)] text-[var(--accent-ink)] shadow-2xs border border-[var(--border)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
          }`}
        >
          <Icon name="compare" size={16} className={viewMode === 'TEMPORAL' ? 'text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'} />
          <span>So sánh đa kỳ (Trước / Sau)</span>
        </button>

        <button
          type="button"
          aria-pressed={viewMode === 'GIS_MAP'}
          onClick={() => setViewMode('GIS_MAP')}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${
            viewMode === 'GIS_MAP'
              ? '[background:var(--cta-bg)] text-[var(--cta-fg)] shadow-2xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
          }`}
        >
          <Icon name="map" size={16} className={viewMode === 'GIS_MAP' ? 'text-[var(--cta-fg)]' : 'text-[var(--text-muted)]'} />
          <span>Vị trí GIS & Không gian</span>
        </button>
      </div>
    </header>
  )
}

export default DefectVerifyHeader
