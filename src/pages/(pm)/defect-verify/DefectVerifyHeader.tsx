import React from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { StatusBadge } from '../../../components/ui/StatusBadge'
import { Defect } from '../../../types/domain'
import { Severity } from '../../../types/enums'
import { ArrowLeft, ArrowLeftRight, CircleCheck, CircleX, Columns2, Layers, Link2, Map } from 'lucide-react'
import { formatKmTrunc2 } from '../ai-review/drawerPresentation'

interface DefectVerifyHeaderProps {
  defect: Defect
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
    <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden flex items-center justify-between gap-4 flex-wrap font-body">
      <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[var(--accent)] via-[var(--accent-strong)] to-transparent opacity-80" />
      {/* Cột trái: Nút quay lại + Tiêu đề + Badge + Selector đổi ứng viên AI / Defect từ API CSDL */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="p-2 bg-[var(--surface-subtle)] hover:bg-[var(--hover-bg)] rounded-xl text-[var(--text-secondary)] hover:text-[var(--foreground)] transition-colors cursor-pointer border border-[var(--border)]"
          title="Quay lại danh sách"
        >
          <ArrowLeft aria-hidden="true" size={20}/>
        </button>
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] ring-4 ring-[var(--accent-subtle)]" />
            <h1 className="text-xl md:text-2xl font-bold text-[var(--foreground)] tracking-tight font-headline">
              Thẩm Định Khiếm Khuyết CSDL: {defect.code}
            </h1>
            <StatusBadge status={defect.status} />
            {severity && <StatusBadge status={severity} />}
            {defect.decision_kind === 'LINK_EXISTING' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)] shadow-2xs">
                <Link2 aria-hidden="true" size={14} className="text-[var(--accent-ink)]"/>
                <span>
                  Đã gom vào hồ sơ cũ ({linkedPriorCode || (defect.linked_defect_id ? `#DEF-${defect.linked_defect_id.slice(0, 8).toUpperCase()}` : 'Khiếm khuyết')})
                </span>
              </span>
            )}
            {defect.decision_kind === 'KEEP_NEW' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs">
                <CircleCheck aria-hidden="true" size={14} className="text-emerald-600"/>
                <span>
                  Đã duyệt tạo mới {defect.linked_defect_id ? `(#DEF-${defect.linked_defect_id.slice(0, 8).toUpperCase()})` : ''}
                </span>
              </span>
            )}
            {defect.decision_kind === 'REJECT' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 shadow-2xs">
                <CircleX aria-hidden="true" size={14} className="text-rose-600"/>
                <span>Đã từ chối (Báo sai)</span>
              </span>
            )}

            {/* Selector nhanh giữa các AI Candidate / Defect thực tế trong CSDL */}
            {availableItems.length > 0 && (
              <div className="ml-2 flex items-center gap-1.5 text-xs bg-[var(--surface-subtle)] px-3 py-1 rounded-full border border-[var(--border)]">
                <ArrowLeftRight aria-hidden="true" size={16} className="text-[var(--text-muted)]"/>
                <span className="text-[var(--text-muted)] font-semibold">Hồ sơ CSDL:</span>
                <select
                  value={defect.id}
                  onChange={(e) =>
                    navigate(
                      `${basePath}/defects/${e.target.value}/${viewMode === 'TEMPORAL' ? 'verify-b' : 'verify-a'}`,
                      { state: location.state }
                    )
                  }
                  className="bg-transparent font-bold text-[var(--foreground)] cursor-pointer focus:outline-none max-w-[280px] truncate"
                  title="Chuyển sang xem khiếm khuyết khác từ CSDL Backend"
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
                Km {formatKmTrunc2(defect.chainage_km)}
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
      <div className="flex items-center bg-[var(--surface-subtle)] p-1.5 rounded-full border border-[var(--border)] gap-1">
        <button
          type="button"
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
          <Layers aria-hidden="true" size={16} className={viewMode === 'SINGLE' ? 'text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'}/>
          <span>Khung bao AI (Đơn kỳ)</span>
        </button>

        <button
          type="button"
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
          <Columns2 aria-hidden="true" size={16} className={viewMode === 'TEMPORAL' ? 'text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'}/>
          <span>So sánh đa kỳ (Trước / Sau)</span>
        </button>

        <button
          type="button"
          onClick={() => setViewMode('GIS_MAP')}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${
            viewMode === 'GIS_MAP'
              ? '[background:var(--cta-bg)] text-[var(--cta-fg)] shadow-2xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
          }`}
        >
          <Map aria-hidden="true" size={16} className={viewMode === 'GIS_MAP' ? 'text-[var(--cta-fg)]' : 'text-[var(--text-muted)]'}/>
          <span>Vị trí GIS & Không gian</span>
        </button>
      </div>
    </div>
  )
}

export default DefectVerifyHeader
