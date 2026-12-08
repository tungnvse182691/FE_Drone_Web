import { useState } from 'react'
import { useAuthStore } from '../../../store/authStore'
import { TriageCase } from './types'
import { triageService } from '../../../api/services/triageService'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { useCaseNavigationState } from './CaseNavigationGuard'

export interface UseAIReviewSurveyActionsProps {
  setCases: React.Dispatch<React.SetStateAction<TriageCase[]>>
  selectedCase: TriageCase
  showToast: (msg: string) => void
  targetTriageCase: TriageCase | null
  setTargetTriageCase: (c: TriageCase | null) => void
}

export const useAIReviewSurveyActions = ({
  setCases,
  selectedCase,
  showToast,
  targetTriageCase,
  setTargetTriageCase,
}: UseAIReviewSurveyActionsProps) => {
  // Modal Yêu cầu đo đạc bổ sung / Bay drone lại (WF-11 / NEEDS_MEASUREMENT)
  const [isRequestSurveyModalOpen, setIsRequestSurveyModalOpen] = useState<boolean>(false)
  const [surveyMode, setSurveyMode] = useState<'MEASURE_ONLY' | 'DRONE_RESURVEY'>('MEASURE_ONLY')
  const [surveyReason, setSurveyReason] = useState<string>('')
  const [surveyAssignedCrew, setSurveyAssignedCrew] = useState<string>(
    'Tổ đo đạc hiện trường 01 (Km 1020 - Km 1035)'
  )
  const [surveySlaHours, setSurveySlaHours] = useState<number>(24)
  const submitGuard = useSubmitGuard()
  const [busy, setBusy] = useState(false)
  useCaseNavigationState(isRequestSurveyModalOpen && Boolean(surveyReason || surveyAssignedCrew || surveyMode !== 'MEASURE_ONLY' || surveySlaHours !== 24), busy)

  const handleOpenRequestSurveyModal = (c?: TriageCase) => {
    const target = c || selectedCase
    setTargetTriageCase(target)
    setSurveyReason(
      target.conclusion_reason || ''
    )
    setSurveyMode('MEASURE_ONLY')
    setSurveyAssignedCrew('')
    setSurveySlaHours(24)
    setIsRequestSurveyModalOpen(true)
  }

  const handleConfirmRequestSurvey = async () => {
    const finalReason = surveyReason.trim()
    if (!finalReason) { showToast('Vui lòng nhập lý do yêu cầu bổ sung bằng chứng.'); return }
    if (finalReason.length > 1000) { showToast('Lý do yêu cầu bổ sung tối đa 1.000 ký tự.'); return }
    const targetId = targetTriageCase ? targetTriageCase.id : selectedCase.id
    const targetCode = targetTriageCase ? targetTriageCase.code : selectedCase.code
    const epoch = useAuthStore.getState().authEpoch
    if (!submitGuard.acquire()) return
    setBusy(true)
    try {
      const result = await triageService.concludeCase(targetId, {
        outcome: 'NEEDS_EVIDENCE', reason: finalReason,
        version: targetTriageCase?.version || selectedCase.version
      })
      if (useAuthStore.getState().authEpoch !== epoch) return
      setCases(prev => prev.map(item => item.id === targetId ? { ...item, ...result, project_name: item.project_name } : item))
      showToast(`Đã ghi nhận yêu cầu bổ sung bằng chứng cho hồ sơ ${targetCode}.`)
      setIsRequestSurveyModalOpen(false)
    } catch (error: any) {
      if (useAuthStore.getState().authEpoch !== epoch) return
      if (error.serverCase) setCases(prev => prev.map(item => item.id === targetId ? { ...item, ...error.serverCase, project_name: item.project_name } : item))
      showToast(error.message || 'Không thể ghi nhận yêu cầu bổ sung bằng chứng.')
    } finally { submitGuard.release(); setBusy(false) }
  }

  return {
    isRequestSurveyModalOpen,
    setIsRequestSurveyModalOpen: (open: boolean) => { if (open || !busy) setIsRequestSurveyModalOpen(open) },
    surveyMode,
    setSurveyMode,
    surveyReason,
    setSurveyReason,
    surveyAssignedCrew,
    setSurveyAssignedCrew,
    surveySlaHours,
    setSurveySlaHours,
    handleOpenRequestSurveyModal,
    handleConfirmRequestSurvey
  }
}
