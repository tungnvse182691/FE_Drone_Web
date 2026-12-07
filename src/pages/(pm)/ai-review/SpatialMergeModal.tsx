import React from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import type { TriageCase } from './types'

export interface SpatialMergeModalProps {
  isOpen: boolean
  onClose: () => void
  selectedCase: TriageCase
  onExecuteMerge: () => void
}

export const SpatialMergeModal: React.FC<SpatialMergeModalProps> = ({
  isOpen,
  onClose,
  selectedCase,
  onExecuteMerge,
}) => {
  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Hộp thư tiếp nhận', onClick: onClose },
        { label: 'Gộp phản ánh trùng lặp' },
      ]}
      title="Gộp phản ánh trùng lặp không gian"
      subtitle="Thuật toán Spatial Clustering bán kính R ≤ 2.5 mét."
      backLabel="Quay lại"
    >
      <div className="max-w-xl rg-holo-card p-6 space-y-4 text-xs">
        <div className="p-3.5 bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] rounded-xl space-y-1">
          <span className="font-bold text-[var(--rg-text)]">Hồ sơ gốc tiếp nhận chính:</span>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--rg-text-secondary)]">
            <span className="font-mono font-bold text-[#f97316]">
              {selectedCase.code} ({selectedCase.defect_title})
            </span>
            <span>
              {selectedCase.stationing} - {selectedCase.project_name}
            </span>
          </div>
        </div>

        <div>
          <span className="rg-label mb-1.5">
            Danh sách phản ánh vệ tinh lân cận sẽ gộp vào hồ sơ gốc
          </span>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {selectedCase.cluster_duplicates?.map((dup) => (
              <div
                key={dup.code}
                className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[var(--rg-text)]">{dup.code}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/35">
                      Cách tâm {dup.distance_m}m
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--rg-text-muted)]">
                    {dup.source} · {dup.reporter}
                  </span>
                </div>
                <span className="text-[10px] text-emerald-400 font-bold bg-emerald-500/15 px-2.5 py-1 rounded-lg border border-emerald-500/35">
                  Sẽ gộp ảnh &amp; ghi chú
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-3 bg-amber-500/12 rounded-xl border border-amber-500/35 text-[11px] text-amber-400 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Các hồ sơ phụ chuyển sang trạng thái <strong>MERGED</strong>, ảnh bằng chứng hiện trường được đính kèm vào Case gốc.
          </span>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--rg-border)]">
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton type="button" variant="primary" size="sm" onClick={onExecuteMerge}>
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Xác nhận gộp phản ánh</span>
          </ArcButton>
        </div>
      </div>
    </PageModalSlot>
  )
}
