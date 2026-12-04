import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import { formatCaseDate } from './drawerPresentation'
import type { TriageCase } from './types'

export interface DrawerHeaderProps {
  selectedCase: TriageCase
  onOpenPhotoZoomModal: () => void
}

export const DrawerHeader: React.FC<DrawerHeaderProps> = ({
  selectedCase,
  onOpenPhotoZoomModal,
}) => {
  const isLinkedCase = selectedCase.case_status === 'LINKED'

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-border bg-white p-4 sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200/90 flex items-center justify-center text-brand-gold shadow-2xs shrink-0">
          <Icon name="description" size={20} className="text-brand-gold" />
        </div>
        <div className="min-w-0 break-words">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 id="case-workspace-title" className="text-xl font-bold text-brand-dark">{isLinkedCase ? 'Lịch sử hồ sơ' : 'Hồ sơ thẩm định'}</h1>
            {selectedCase.code && <span className="text-xs font-semibold text-slate-600" title={selectedCase.id}>{selectedCase.code}</span>}
            {(isLinkedCase || selectedCase.master_case_id) && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-200">
                Đã gộp trùng
              </span>
            )}
            {selectedCase.linked_report_ids && selectedCase.linked_report_ids.length > 0 && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-200">
                Hồ sơ gốc ({selectedCase.linked_report_ids.length})
              </span>
            )}
          </div>
          <p className="text-xs text-brand-dark mt-0.5">
            Tạo hồ sơ lúc {formatCaseDate(selectedCase.created_at) ?? 'chưa có thời gian'}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 text-slate-400">
        {!isLinkedCase && <button
          onClick={onOpenPhotoZoomModal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold transition-colors cursor-pointer"
          title="Mở rộng chi tiết"
          type="button"
        >
          <Icon name="fullscreen" size={16} />
          <span>Phóng to ảnh</span>
        </button>}
      </div>
    </header>
  )
}
