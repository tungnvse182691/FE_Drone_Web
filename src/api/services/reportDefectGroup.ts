import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { aiApiErrorText } from './aiRunDetailService'
import { caseReportService } from './caseReportService'
import { reportKeepNewCommands, type ReportDecisionResult } from './reportKeepNewCommands'
import { surveyService } from './surveyService'

export interface ReportDefectGroupPlan {
  reportIds: string[]
  reason: string
  kind: 'KEEP_NEW' | 'LINK_EXISTING'
  targetId?: string
  linked: string[]
  errors: Record<string, string>
}

const running = new Set<string>()

export function reportDefectGroupKey(projectId: string, caseId: string, primaryId: string) {
  return `rg_report_defect_group_${useAuthStore.getState().user?.id}_${projectId}_${caseId}_${primaryId}`
}

export function readReportDefectGroup(key: string): ReportDefectGroupPlan | null {
  const stored = sessionStorage.getItem(key)
  return stored ? JSON.parse(stored) : null
}

export function findRelatedReportDefectGroup(projectId: string, caseId: string, reportId: string) {
  const prefix = reportDefectGroupKey(projectId, caseId, '')
  for (let index = sessionStorage.length - 1; index >= 0; index--) {
    const key = sessionStorage.key(index)
    if (!key?.startsWith(prefix)) continue
    const plan = readReportDefectGroup(key)
    if (plan?.reportIds.includes(reportId)) return { primaryId: key.slice(prefix.length), plan }
  }
  return null
}

export function saveReportDefectGroup(key: string, plan: ReportDefectGroupPlan) {
  sessionStorage.setItem(key, JSON.stringify(plan))
}

export async function linkReportSources(projectId: string, caseId: string, primaryId: string, confirmedTargetId?: string,
  inspection?: { members: readonly string[]; signal: AbortSignal; current?: ReportDecisionResult['decision'] }) {
  const { user, authEpoch } = useAuthStore.getState()
  if (user?.role !== RoleCode.PROJECT_MANAGER) throw new Error('Chỉ PM được liên kết phản ánh.')
  const active = () => !inspection?.signal.aborted && useAuthStore.getState().authEpoch === authEpoch
  const key = reportDefectGroupKey(projectId, caseId, primaryId)
  const plan = readReportDefectGroup(key)
  if (!plan || confirmedTargetId && plan.targetId && plan.targetId !== confirmedTargetId) {
    throw new Error('Khiếm khuyết không khớp lượt liên kết đã xác nhận.')
  }
  const commandScope = `${user.id}:${projectId}:${caseId}`
  if (!inspection) {
    if (running.has(commandScope)) throw new Error('Đang xử lý lượt liên kết này.')
    running.add(commandScope)
  }
  try {
    if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
    if (!plan.targetId && plan.kind === 'KEEP_NEW') {
      // Reference phục hồi đích dự kiến sau gián đoạn. GET hiện hành vẫn phải xác nhận đích.
      if (confirmedTargetId) {
        plan.targetId = confirmedTargetId
      } else {
        const reference = reportKeepNewCommands.reference(projectId, primaryId)
        if (reference?.commandKey) plan.targetId = reference.defectId
      }
    }
    let defectId = plan.targetId
    let defect: ReportDecisionResult['defect'] | undefined
    const members = new Set(inspection?.members ?? (await caseReportService.read(caseId)).map(report => report.reportId))
    const checkMember = (id: string) => async () => {
      if (!(await caseReportService.read(caseId)).some(report => report.reportId === id)) throw new Error('Phản ánh đã rời hồ sơ.')
      if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
    }
    if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
    const linked: string[] = []
    const decisions: Record<string, ReportDecisionResult['decision']> = {}
    const currentDecisions: Record<string, ReportDecisionResult['decision'] | null> = {}
    const errors: Record<string, string> = {}
    let pending = false
    for (const reportId of [primaryId, ...plan.reportIds]) {
      try {
        if (!members.has(reportId)) throw new Error('Phản ánh đã rời hồ sơ.')
        let current = inspection?.current?.sourceId === reportId ? inspection.current
          : await surveyService.getCurrentCandidateDecision(projectId, 'REPORT', reportId, inspection?.signal)
        if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
        const isPrimary = reportId === primaryId
        currentDecisions[reportId] = current
        if (!inspection && isPrimary) {
          const beforeWrite = checkMember(reportId)
          const keep = reportKeepNewCommands.pending(projectId, reportId)
          if (plan.kind === 'KEEP_NEW' && keep && keep.body.reason === plan.reason &&
              (!current || current.decision === 'KEEP_NEW' && (!defectId || current.defectId === defectId))) {
            const recovered = await reportKeepNewCommands.run(projectId, keep.body, beforeWrite)
            current = recovered.decision
            defect = recovered.defect
            defectId = plan.targetId = current.defectId ?? undefined
          }
          if (plan.kind === 'LINK_EXISTING' && defectId && (!current || current.decision === 'LINK_EXISTING' && current.defectId === defectId) &&
              !plan.linked.includes(reportId) && !plan.linked.length && !keep) {
            const expected = { targetDefectId: defectId, reason: plan.reason }
            if (surveyService.hasPendingCandidate(projectId, reportId)) {
              current = await surveyService.resumeCandidate(projectId, 'REPORT', reportId, expected, beforeWrite)
            } else if (!current) {
              current = await linkToConfirmedDefect(projectId, reportId, expected, active, beforeWrite)
            }
          }
          currentDecisions[reportId] = current
        }
        if (!defectId) throw new Error('Chưa xác minh được khiếm khuyết đích. Đối chiếu yêu cầu đang chờ ở nguồn chính.')
        if (current && (current.sourceKind !== 'REPORT' || current.sourceId !== reportId ||
            current.defectId !== defectId || isPrimary && current.decision !== plan.kind)) {
          throw new Error('Xung đột: quyết định hiện hành không khớp lượt liên kết.')
        }
        if (!current && (plan.linked.includes(reportId) || isPrimary && (plan.kind === 'KEEP_NEW' || plan.linked.length > 0))) {
          throw new Error('Xung đột: phản ánh đã xác nhận trước đó hiện chưa có quyết định.')
        }
        let decision = current
        if (isPrimary && !inspection && decision && !defect) {
          defect = (await reportKeepNewCommands.readDecisionDefect(projectId, decision)).defect
        }
        if (!isPrimary) {
          const held = surveyService.hasPendingCandidate(projectId, reportId)
          pending ||= held
          const primaryVerified = linked.includes(primaryId)
          if (!inspection && !current && !primaryVerified) throw new Error('Cần xác nhận nguồn chính trước khi tiếp tục liên kết.')
          if (!inspection && primaryVerified && (!current || held && current.decision === 'LINK_EXISTING')) {
            if (reportKeepNewCommands.pending(projectId, reportId)) throw new Error('Phản ánh có lệnh ghi nhận mới đang chờ đối chiếu.')
            const expected = { targetDefectId: defectId, reason: plan.reason }
            decision = held
              ? await surveyService.resumeCandidate(projectId, 'REPORT', reportId, expected, checkMember(reportId))
              : await linkToConfirmedDefect(projectId, reportId, expected, active, checkMember(reportId))
            if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
            if (decision.sourceKind !== 'REPORT' || decision.sourceId !== reportId || decision.decision !== 'LINK_EXISTING' || decision.defectId !== defectId) {
              throw new Error('Kết quả đọc lại không khớp phản ánh và khiếm khuyết.')
            }
          }
          if (!inspection && decision) {
            if (decision.decision !== 'KEEP_NEW' && decision.decision !== 'LINK_EXISTING') throw new Error('Quyết định không xác nhận liên kết.')
            reportKeepNewCommands.recordReference(projectId, reportId, decision.id, decision.decision, defectId)
          }
        }
        if (!decision) {
          if (inspection) continue
          throw new Error('Chưa xác nhận được quyết định phản ánh.')
        }
        decisions[reportId] = decision
        currentDecisions[reportId] = decision
        linked.push(reportId)
        if (!inspection && !plan.linked.includes(reportId)) plan.linked.push(reportId)
        delete plan.errors[reportId]
      } catch (error) {
        if (!active()) throw error
        errors[reportId] = plan.errors[reportId] = aiApiErrorText(error)
      }
      if (!inspection) saveReportDefectGroup(key, plan)
    }
    const pendingPrimary = !!reportKeepNewCommands.pending(projectId, primaryId) || surveyService.hasPendingCandidate(projectId, primaryId)
    return { linked, decisions, currentDecisions, errors, defect, pending: pendingPrimary || (inspection ? pending : plan.reportIds.some(id => surveyService.hasPendingCandidate(projectId, id))), targetId: defectId, total: plan.reportIds.length + 1 }
  } finally {
    if (!inspection) running.delete(commandScope)
  }
}

async function linkToConfirmedDefect(
  projectId: string,
  reportId: string,
  expected: { targetDefectId: string; reason: string },
  active: () => boolean,
  beforeWrite: () => Promise<void>,
) {
  // Đích đã được PM xác nhận qua quyết định của nguồn chính. Danh sách đề xuất chỉ cung cấp phiên bản nguồn và hình học.
  const page = await surveyService.getCandidateMatches(projectId, 'REPORT', reportId)
  const { defect: target } = await surveyService.getDefectById(projectId, expected.targetDefectId)
  if (target.id !== expected.targetDefectId || target.projectId !== projectId || !target.version) {
    throw new Error('Không xác minh được khiếm khuyết đích hoặc phiên bản đích từ máy chủ.')
  }
  if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
  return surveyService.decideCandidate(projectId, {
    sourceKind: 'REPORT',
    sourceId: reportId,
    decision: 'LINK_EXISTING',
    sourceVersion: page.source.version,
    geometryVersion: page.geometryVersion,
    targetVersion: target.version,
    ...expected,
  }, false, beforeWrite)
}
