import React from 'react'
import { HardHat, ShieldCheck } from 'lucide-react'
import { PageHeader } from '../../../components/ui/PageHeader'
import { StatusBar } from './StatusBar'
import { ActionButtons } from './ActionButtons'
import { CaseItem } from './types'
import { AcceptancePackage } from '../../../api/services/acceptanceService'

export interface CloseoutHeaderProps {
  currentPackage: AcceptancePackage | null
  currentItem: CaseItem
  caseItems: CaseItem[]
  selectedItemId: string
  setSelectedItemId: (id: string) => void
  isSupervisorView: boolean
  isPMView: boolean
  basePath: string
  isCaseClosed: boolean
  allItemsAccepted: boolean
  acceptedCount: number
  busy?: boolean
  onOpenExportModal: () => void
  onOpenReworkModal: () => void
  onAcceptItem: () => void
  onPMCloseFastTrack: () => void
  onPMSubmitToSupervisor: () => void
  onNavigateHome: () => void
  onNavigateProposals: () => void
}

export const CloseoutHeader: React.FC<CloseoutHeaderProps> = ({
  currentPackage,
  currentItem,
  caseItems,
  selectedItemId,
  setSelectedItemId,
  isSupervisorView,
  isPMView,
  isCaseClosed,
  allItemsAccepted,
  acceptedCount,
  busy,
  onOpenExportModal,
  onOpenReworkModal,
  onAcceptItem,
  onPMCloseFastTrack,
  onPMSubmitToSupervisor,
  onNavigateHome,
  onNavigateProposals,
}) => {
  const totalNonCancelled = caseItems.filter((i) => i.status !== 'CANCELLED').length
  const progressPct = Math.round((acceptedCount / (caseItems.length || 1)) * 100)

  return (
    <PageHeader
      breadcrumbs={[
        { label: 'Tổng quan', onClick: onNavigateHome },
        { label: 'Nghiệm thu', onClick: onNavigateProposals },
        { label: currentPackage?.code || currentPackage?.title || 'Hồ sơ' },
      ]}
      onBack={onNavigateProposals}
      backLabel="Quay lại danh sách"
      title={
        currentPackage
          ? [currentPackage.title, currentPackage.code].filter(Boolean).join(' · ')
          : 'Hồ sơ nghiệm thu'
      }
      subtitle={`${currentPackage?.project_name || 'Chưa có dự án'} · ${currentItem.route_name || 'Chưa rõ tuyến'} · Đội: ${currentItem.after_crew}`}
      badge={
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#f97316]/15 border border-[#f97316]/35 text-[#f97316]">
          {isSupervisorView ? (
            <ShieldCheck className="w-3.5 h-3.5" />
          ) : (
            <HardHat className="w-3.5 h-3.5" />
          )}
          <span>{isSupervisorView ? 'Kỹ sư Giám sát' : 'Chỉ huy trưởng (PM)'}</span>
        </span>
      }
      filters={
        <div className="space-y-3.5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] uppercase tracking-wider font-bold text-[var(--rg-text-muted)] mr-1">
                Hạng mục:
              </span>
              {caseItems.map((item) => {
                const isSelected = selectedItemId === item.id
                return (
                  <button
                    key={item.id}
                    onClick={() => setSelectedItemId(item.id)}
                    type="button"
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                      isSelected
                        ? 'bg-[#f97316] text-white border-[#ea580c] shadow-xs'
                        : 'bg-[var(--rg-surface-subtle)] border-[var(--rg-border)] text-[var(--rg-text-secondary)] hover:border-[#f97316]/50'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        item.status === 'ACCEPTED'
                          ? 'bg-emerald-400'
                          : item.status === 'PENDING_INSPECTION'
                          ? 'bg-amber-400 animate-pulse'
                          : item.status === 'REWORK_REQUIRED'
                          ? 'bg-rose-400'
                          : 'bg-slate-400'
                      }`}
                    />
                    <span>{item.title}</span>
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-2.5 text-xs shrink-0">
              <span className="text-[var(--rg-text-muted)] font-medium">
                Tiến độ:{' '}
                <strong className="text-[var(--rg-text)] font-mono">
                  {acceptedCount}/{totalNonCancelled}
                </strong>{' '}
                đã nghiệm thu
              </span>
              <div className="w-24 bg-[var(--rg-surface-subtle)] h-2 rounded-full overflow-hidden border border-[var(--rg-border)]">
                <div
                  className={`h-full rounded-full rg-bar-fill ${
                    allItemsAccepted ? 'bg-emerald-500' : 'bg-[#f97316]'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              {isCaseClosed && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] text-[var(--rg-text)] text-[10px] font-bold tracking-wider">
                  ĐÃ ĐÓNG GÓI
                </span>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--rg-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
            <StatusBar currentItem={currentItem} />
            <ActionButtons
              currentItem={currentItem}
              isSupervisorView={isSupervisorView}
              isPMView={isPMView}
              allItemsAccepted={allItemsAccepted}
              isCaseClosed={isCaseClosed}
              busy={busy}
              onOpenExportModal={onOpenExportModal}
              onOpenReworkModal={onOpenReworkModal}
              onAcceptItem={onAcceptItem}
              onPMCloseFastTrack={onPMCloseFastTrack}
              onPMSubmitToSupervisor={onPMSubmitToSupervisor}
            />
          </div>
        </div>
      }
    />
  )
}
export default CloseoutHeader
