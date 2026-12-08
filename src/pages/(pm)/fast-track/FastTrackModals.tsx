import React from 'react'
import {
  PolicyRuleSelection,
  FastTrackTaskInput,
  PolicyThresholdConfig,
  DefectItem,
  CrewTeam,
  AuditLogItem,
  RoadCoverageFact
} from './types'
import type { FastTrackPolicyEditor } from './useFastTrackPolicy'
import { PolicyModal } from './PolicyModal'
import { AuditModal } from './AuditModal'
import { DefectDetailModal } from './DefectDetailModal'
import { FastTrackDispatchModal } from './FastTrackDispatchModal'

interface FastTrackModalsProps {
  policyEditor:FastTrackPolicyEditor
  roadCoverage: RoadCoverageFact | null
  ruleSelection: PolicyRuleSelection
  setRuleSelection: React.Dispatch<React.SetStateAction<PolicyRuleSelection>>
  projectId: string
  actionError: string
  isPolicyModalOpen: boolean
  setIsPolicyModalOpen: (open: boolean) => void
  currentPolicy: PolicyThresholdConfig | null
  formVersionName: string
  setFormVersionName: (v: string) => void
  formMaxArea: string
  setFormMaxArea: (v: string) => void
  formMaxDepth: string
  setFormMaxDepth: (v: string) => void
  formPolicyNote: string
  setFormPolicyNote: (v: string) => void
  handleApplyPolicy: (shouldPublish: boolean) => void
  isAuditModalOpen: boolean
  setIsAuditModalOpen: (open: boolean) => void
  auditLogs: AuditLogItem[]
  detailDefect: DefectItem | null
  setDetailDefect: (defect: DefectItem | null) => void
  isDispatchModalOpen: boolean
  setIsDispatchModalOpen: (open: boolean) => void
  selectedDefectIds: string[]
  selectedItems: DefectItem[]
  selectedDispatchCrew: string
  setSelectedDispatchCrew: (crew: string) => void
  crewTeams: CrewTeam[]
  dispatchNotes: string
  setDispatchNotes: (notes: string) => void
  handleExecuteDispatch: (task: FastTrackTaskInput) => Promise<string | undefined>
  showToast?: (message: string) => void
}

export const FastTrackModals: React.FC<FastTrackModalsProps> = ({
  policyEditor,
  roadCoverage,
  ruleSelection, setRuleSelection,
  projectId, actionError,
  isPolicyModalOpen,
  setIsPolicyModalOpen,
  currentPolicy,
  formVersionName,
  setFormVersionName,
  formMaxArea,
  setFormMaxArea,
  formMaxDepth,
  setFormMaxDepth,
  formPolicyNote,
  setFormPolicyNote,
  handleApplyPolicy,
  isAuditModalOpen,
  setIsAuditModalOpen,
  auditLogs,
  detailDefect,
  setDetailDefect,
  isDispatchModalOpen,
  setIsDispatchModalOpen,
  selectedDefectIds,
  selectedItems,
  selectedDispatchCrew,
  setSelectedDispatchCrew,
  crewTeams,
  dispatchNotes,
  setDispatchNotes,
  handleExecuteDispatch,
  showToast
}) => {
  return (
    <>
      {(
        <PolicyModal
          policyEditor={policyEditor}
          ruleSelection={ruleSelection}
          setRuleSelection={setRuleSelection}
          projectId={projectId}
          actionError={actionError}
          isOpen={isPolicyModalOpen}
          onClose={() => setIsPolicyModalOpen(false)}
          currentPolicy={currentPolicy}
          formVersionName={formVersionName}
          setFormVersionName={setFormVersionName}
          formMaxArea={formMaxArea}
          setFormMaxArea={setFormMaxArea}
          formMaxDepth={formMaxDepth}
          setFormMaxDepth={setFormMaxDepth}
          formPolicyNote={formPolicyNote}
          setFormPolicyNote={setFormPolicyNote}
          handleApplyPolicy={(action) => handleApplyPolicy(action === 'ACTIVATE')}
        />
      )}

      <AuditModal
        projectId={projectId}
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        auditLogs={auditLogs}
      />

      <DefectDetailModal
        key={detailDefect?.id || 'none'}
        detailDefect={detailDefect}
        roadCoverage={roadCoverage}
        onClose={() => setDetailDefect(null)}
        onPrepared={showToast}
        onOpenPolicy={() => { setDetailDefect(null); setIsPolicyModalOpen(true) }}
      />

      <FastTrackDispatchModal
        projectId={projectId}
        actionError={actionError}
        isOpen={isDispatchModalOpen}
        onClose={() => setIsDispatchModalOpen(false)}
        selectedDefectIds={selectedDefectIds}
        selectedItems={selectedItems}
        selectedDispatchCrew={selectedDispatchCrew}
        setSelectedDispatchCrew={setSelectedDispatchCrew}
        crewTeams={crewTeams}
        dispatchNotes={dispatchNotes}
        setDispatchNotes={setDispatchNotes}
        handleExecuteDispatch={handleExecuteDispatch}
        currentPolicy={currentPolicy}
      />
    </>
  )
}
