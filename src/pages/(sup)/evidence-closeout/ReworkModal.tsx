import React from 'react'
import { Info, Send } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgCheckbox, RgInput, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { CaseItem } from './types'

export interface ReworkModalProps {
  isOpen: boolean
  onClose: () => void
  currentItem: CaseItem
  reworkChecklist: {
    bond_coat: boolean
    flatness_3m: boolean
    temperature_slip: boolean
    compaction_k98: boolean
    other_defect: boolean
  }
  setReworkChecklist: React.Dispatch<
    React.SetStateAction<{
      bond_coat: boolean
      flatness_3m: boolean
      temperature_slip: boolean
      compaction_k98: boolean
      other_defect: boolean
    }>
  >
  otherDefectText: string
  setOtherDefectText: (s: string) => void
  reworkNotes: string
  setReworkNotes: (s: string) => void
  onSubmitRework: () => void
  busy?: boolean
  error?: string
}

export const ReworkModal: React.FC<ReworkModalProps> = ({
  isOpen,
  onClose,
  currentItem,
  reworkChecklist,
  setReworkChecklist,
  otherDefectText,
  setOtherDefectText,
  reworkNotes,
  setReworkNotes,
  onSubmitRework,
  busy = false,
  error = '',
}) => {
  const noneSelected =
    !reworkChecklist.bond_coat &&
    !reworkChecklist.flatness_3m &&
    !reworkChecklist.temperature_slip &&
    !reworkChecklist.compaction_k98 &&
    !reworkChecklist.other_defect
  const blocked =
    busy ||
    (reworkChecklist.other_defect && !otherDefectText.trim()) ||
    (noneSelected && !reworkNotes.trim())

  const checklistOptions: { key: keyof typeof reworkChecklist; label: string }[] = [
    { key: 'bond_coat', label: 'Mép nối chưa tưới đủ nhũ tương dính bám CRS-1' },
    { key: 'flatness_3m', label: 'Độ bằng phẳng thước 3m vượt dung sai (> 3mm)' },
    { key: 'temperature_slip', label: 'Thiếu phiếu cân hoặc biên bản đo nhiệt độ thảm rải' },
    { key: 'compaction_k98', label: 'Độ chặt lu lèn móng K98 chưa đạt kiểm định' },
    { key: 'other_defect', label: 'Lý do kỹ thuật khác...' },
  ]

  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={busy ? () => {} : onClose}
      breadcrumbs={[
        { label: 'Hồ sơ nghiệm thu', onClick: busy ? undefined : onClose },
        { label: 'Yêu cầu bổ sung hồ sơ' },
      ]}
      title="Yêu cầu bổ sung hồ sơ"
      subtitle={`${currentItem.title} · Lý trình ${currentItem.chainage}`}
      backLabel="Quay lại hồ sơ"
    >
      <div className="max-w-xl rg-holo-card p-6 space-y-4 text-xs">
        <div className="space-y-2">
          <label className="rg-label">
            Nội dung cần đội hiện trường bổ sung (chọn hoặc ghi ở ô bên dưới)
          </label>
          <div className="space-y-1.5">
            {checklistOptions.map((opt) => (
              <div
                key={opt.key}
                className="p-2.5 bg-[var(--rg-surface-subtle)] hover:border-[#f97316]/45 rounded-xl border border-[var(--rg-border)] transition-colors"
              >
                <RgCheckbox
                  checked={reworkChecklist[opt.key]}
                  onCheckedChange={(checked) =>
                    setReworkChecklist((prev) => ({ ...prev, [opt.key]: !!checked }))
                  }
                  label={opt.label}
                />
              </div>
            ))}

            {reworkChecklist.other_defect && (
              <RgInput
                hideLabel
                label="Nội dung sai sót phát sinh"
                type="text"
                placeholder="Nhập nội dung sai sót phát sinh..."
                value={otherDefectText}
                onChange={(e) => setOtherDefectText(e.target.value)}
              />
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <RgTextarea
            label="Ghi chú yêu cầu bổ sung của PM"
            rows={3}
            placeholder="Nhập nội dung PM yêu cầu đội hiện trường bổ sung…"
            value={reworkNotes}
            onChange={(e) => setReworkNotes(e.target.value)}
            className="resize-none"
          />
        </div>

        {error && <ErrorState title="Không gửi được yêu cầu" message={error} />}

        <div className="p-3 bg-amber-500/12 rounded-xl border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[11px] flex items-start gap-2 leading-relaxed">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>
            PM gửi yêu cầu bổ sung cho bản nộp hiện hành; đội hiện trường nhận trạng thái Cần bổ sung và nộp bản bổ sung.
          </span>
        </div>

        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose} disabled={busy}>
            Hủy bỏ
          </ArcButton>
          <ArcButton
            type="button"
            variant="danger"
            size="sm"
            loading={busy}
            disabled={blocked}
            onClick={onSubmitRework}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Gửi yêu cầu bổ sung</span>
          </ArcButton>
        </StickyFormFooter>
      </div>
    </PageModalSlot>
  )
}
export default ReworkModal
