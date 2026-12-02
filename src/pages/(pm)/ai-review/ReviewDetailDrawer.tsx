import { useCaseReportMedia, reportSourceLabelForCase } from './useCaseReportMedia'
import type { CaseEvidenceRequestState } from './useCaseEvidenceRequest'
import React from 'react'
import { DrawerReportDetails } from './DrawerReportDetails'
import { ReportRoutingPanel } from './ReportRoutingPanel'
import type { TriageCase } from './types'
import { DrawerHeader } from './DrawerHeader'
import { DrawerDecisionBanners } from './DrawerDecisionBanners'
import { DrawerMediaViewer } from './DrawerMediaViewer'
import { DrawerClusterDeduplication } from './DrawerClusterDeduplication'
import { DrawerReporterInfo } from './DrawerReporterInfo'
import { DrawerMergedReportsList } from './DrawerMergedReportsList'
import { DrawerDecisionForm } from './DrawerDecisionForm'
import { DrawerFooter } from './DrawerFooter'

export interface ReviewDetailDrawerProps {
  onCaseChanged?: () => void
  onDefectRecorded?: (message: string) => void
  evidenceRequest?: CaseEvidenceRequestState
  selectedCase: TriageCase
  setSelectedCaseId: (id: string) => void
  cases: TriageCase[]
  currentSeverity: 'UNKNOWN' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  setCurrentSeverity: (s: 'UNKNOWN' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL') => void
  currentUrgency: 'UNKNOWN' | 'NORMAL' | 'URGENT' | 'EMERGENCY'
  setCurrentUrgency: (u: 'UNKNOWN' | 'NORMAL' | 'URGENT' | 'EMERGENCY') => void
  currentArea: number
  setCurrentArea: (a: number) => void
  currentDepth: number
  setCurrentDepth: (d: number) => void
  currentNotes: string
  setCurrentNotes: (n: string) => void
  isSupervisor?: boolean
  onVerifyDefect: (c?: TriageCase) => void
  onOpenNoDefectModal: (c?: TriageCase) => void
  onConclusionOutOfScope: (c?: TriageCase) => void
  onResetConclusion: (c?: TriageCase) => void
  onOpenRequestSurveyModal: (c?: TriageCase) => void
  onOpenPublishModal: (c?: TriageCase) => void
  onNavigateFastTrack: (c: TriageCase) => void
  onUnlinkReport: (childId: string) => void
  onOpenTriageProject: (c: TriageCase) => void
  onOpenPhotoZoomModal: () => void
  onOpenMergeModal: (c: TriageCase) => void
  onToggleClusterItem: (code: string) => void
  onClose?: () => void
  onCloseTab?: () => void
}

export const ReviewDetailDrawer: React.FC<ReviewDetailDrawerProps> = ({
  onCaseChanged,
  onDefectRecorded,
  selectedCase,
  evidenceRequest,
  setSelectedCaseId,
  cases,
  currentSeverity,
  setCurrentSeverity,
  currentUrgency,
  setCurrentUrgency,
  currentArea,
  setCurrentArea,
  currentDepth,
  setCurrentDepth,
  currentNotes,
  setCurrentNotes,
  isSupervisor = false,
  onVerifyDefect,
  onOpenNoDefectModal,
  onConclusionOutOfScope,
  onResetConclusion,
  onOpenRequestSurveyModal,
  onOpenPublishModal,
  onNavigateFastTrack,
  onUnlinkReport,
  onOpenTriageProject,
  onOpenPhotoZoomModal,
  onOpenMergeModal,
  onToggleClusterItem,
  onClose,
  onCloseTab,
}) => {
  const handleClose = onClose || onCloseTab
  const media = useCaseReportMedia()
  const sourceLabel = reportSourceLabelForCase(selectedCase.id, media, selectedCase.source_label)

  return (
    <div className="w-full bg-white flex flex-col h-full max-h-[95vh] overflow-hidden rounded-2xl">
      {/* Modal Header */}
      <DrawerHeader
        sourceLabel={sourceLabel}
        selectedCase={selectedCase}
        onOpenPhotoZoomModal={onOpenPhotoZoomModal}
        handleClose={handleClose}
      />

      {/* Modal Body - Scrollable */}
      <div className="p-6 overflow-y-auto max-h-[calc(95vh-120px)]">
        {selectedCase.case_status === 'LINKED' ? <>
          {selectedCase.master_case_id && <button type="button" className="rg-btn mb-3" onClick={() => setSelectedCaseId(selectedCase.master_case_id!)}>Xem hồ sơ chính</button>}
          <DrawerReportDetails key={selectedCase.id} caseId={selectedCase.id} caseStatus={selectedCase.case_status} />
        </> : <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Ảnh, Bản đồ, Người phản ánh, Nhóm gộp trùng */}
          <div className="lg:col-span-7 space-y-4">
            <DrawerDecisionBanners
              selectedCase={selectedCase}
              setSelectedCaseId={setSelectedCaseId}
              onUnlinkReport={onUnlinkReport}
              onResetConclusion={onResetConclusion}
              isSupervisor={isSupervisor}
            />

            <DrawerReportDetails key={selectedCase.id} caseId={selectedCase.id} caseStatus={selectedCase.case_status} onSplit={isSupervisor ? undefined : async reportId => { await onUnlinkReport(reportId) }} />
            <ReportRoutingPanel key={selectedCase.id} caseId={selectedCase.id} caseVersion={selectedCase.etag || selectedCase.version} caseStatus={selectedCase.case_status} routingDisposition={selectedCase.routingDisposition} onCaseChanged={onCaseChanged} onNotify={onDefectRecorded} />
            <DrawerMediaViewer
              sourceLabel={sourceLabel}
              selectedCase={selectedCase}
              onOpenPhotoZoomModal={onOpenPhotoZoomModal}
            />

            <DrawerClusterDeduplication
              selectedCase={selectedCase}
              onToggleClusterItem={onToggleClusterItem}
              onOpenMergeModal={onOpenMergeModal}
              isSupervisor={isSupervisor}
            />

            <DrawerReporterInfo
              sourceLabel={sourceLabel}
              selectedCase={selectedCase}
              onOpenTriageProject={onOpenTriageProject}
              isSupervisor={isSupervisor}
            />

            <DrawerMergedReportsList
              selectedCase={selectedCase}
              cases={cases}
              isSupervisor={isSupervisor}
              onUnlinkReport={onUnlinkReport}
            />
          </div>

          {/* RIGHT COLUMN: Biểu mẫu quyết định kỹ thuật & hành động thẩm định */}
          <div className="lg:col-span-5 space-y-4 bg-slate-50/80 p-5 rounded-2xl border border-slate-200/80">
            <DrawerDecisionForm
              onDefectRecorded={onDefectRecorded}
              sourceLabel={sourceLabel}
              evidenceRequest={evidenceRequest}
              selectedCase={selectedCase}
              currentSeverity={currentSeverity}
              setCurrentSeverity={setCurrentSeverity}
              currentUrgency={currentUrgency}
              setCurrentUrgency={setCurrentUrgency}
              currentArea={currentArea}
              setCurrentArea={setCurrentArea}
              currentDepth={currentDepth}
              setCurrentDepth={setCurrentDepth}
              currentNotes={currentNotes}
              setCurrentNotes={setCurrentNotes}
              isSupervisor={isSupervisor}
              onVerifyDefect={onVerifyDefect}
              onOpenNoDefectModal={onOpenNoDefectModal}
              onConclusionOutOfScope={onConclusionOutOfScope}
              onOpenRequestSurveyModal={onOpenRequestSurveyModal}
              onOpenPublishModal={onOpenPublishModal}
              onNavigateFastTrack={onNavigateFastTrack}
            />
          </div>
        </div>}
      </div>

      {/* Modal Footer */}
      <DrawerFooter handleClose={handleClose} />
    </div>
  )
}
