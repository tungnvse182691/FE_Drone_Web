import { useCaseReportMedia, reportSourceLabelForCase } from './useCaseReportMedia'
import type { CaseEvidenceRequestState } from './useCaseEvidenceRequest'
import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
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
}) => {
  const media = useCaseReportMedia()
  const sourceLabel = reportSourceLabelForCase(selectedCase.id, media, selectedCase.source_label)

  return (
    <div className="min-w-0 space-y-3">
      <DrawerHeader selectedCase={selectedCase} />

      <div className="min-w-0">
        {selectedCase.case_status === 'LINKED' ? <>
          {selectedCase.master_case_id && <button type="button" className="rg-btn mb-3" onClick={() => setSelectedCaseId(selectedCase.master_case_id!)}>Xem hồ sơ chính</button>}
          <DrawerReportDetails key={selectedCase.id} caseId={selectedCase.id} caseStatus={selectedCase.case_status} />
        </> : <div className="space-y-3">
            <DrawerReporterInfo
              sourceLabel={sourceLabel}
              selectedCase={selectedCase}
              onOpenTriageProject={onOpenTriageProject}
              onSplitReport={isSupervisor ? undefined : async reportId => { await onUnlinkReport(reportId) }}
              isSupervisor={isSupervisor}
            />

            <DrawerDecisionBanners
              selectedCase={selectedCase}
              setSelectedCaseId={setSelectedCaseId}
              onUnlinkReport={onUnlinkReport}
              onResetConclusion={onResetConclusion}
              isSupervisor={isSupervisor}
            />

            <ReportRoutingPanel key={selectedCase.id} caseId={selectedCase.id} caseVersion={selectedCase.etag || selectedCase.version} caseStatus={selectedCase.case_status} routingDisposition={selectedCase.routingDisposition} onCaseChanged={onCaseChanged} onNotify={onDefectRecorded}>
              {(map, routingDecision) => <>
                <div className="grid gap-3 lg:grid-cols-2 items-start">
                  <DrawerMediaViewer
                    sourceLabel={sourceLabel}
                    selectedCase={selectedCase}
                    onOpenPhotoZoomModal={onOpenPhotoZoomModal}
                  />
                  {map}
                </div>

                {!isSupervisor && selectedCase.project_id && media?.caseId === selectedCase.id && media.selected && (
                  <ArcButton type="button" variant="secondary" size="sm" onClick={() => onOpenMergeModal(selectedCase)}>
                    Tìm phản ánh gần ảnh này
                  </ArcButton>
                )}

                <DrawerClusterDeduplication
                  selectedCase={selectedCase}
                  onToggleClusterItem={onToggleClusterItem}
                  onOpenMergeModal={onOpenMergeModal}
                  isSupervisor={isSupervisor}
                />

                <DrawerMergedReportsList
                  selectedCase={selectedCase}
                  cases={cases}
                  isSupervisor={isSupervisor}
                  onUnlinkReport={onUnlinkReport}
                />

                <div className={routingDecision ? 'grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : ''}>
                  {routingDecision}
                  <div className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/70 p-3">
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
                      onOpenNoDefectModal={onOpenNoDefectModal}
                      onConclusionOutOfScope={onConclusionOutOfScope}
                      onOpenRequestSurveyModal={onOpenRequestSurveyModal}
                      onOpenPublishModal={onOpenPublishModal}
                      onNavigateFastTrack={onNavigateFastTrack}
                    />
                  </div>
                </div>
              </>}
            </ReportRoutingPanel>
        </div>}
      </div>

    </div>
  )
}
