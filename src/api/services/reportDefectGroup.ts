import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { aiApiErrorText } from './aiRunDetailService'
import { caseReportService } from './caseReportService'
import { reportKeepNewCommands } from './reportKeepNewCommands'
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

export function saveReportDefectGroup(key: string, plan: ReportDefectGroupPlan) {
  sessionStorage.setItem(key, JSON.stringify(plan))
}

export async function linkReportSources(projectId: string, caseId: string, primaryId: string, confirmedTargetId?: string) {
  const { user, authEpoch } = useAuthStore.getState()
  if (user?.role !== RoleCode.PROJECT_MANAGER) throw new Error('Chỉ PM được liên kết phản ánh.')
  const active = () => useAuthStore.getState().authEpoch === authEpoch
  const key = reportDefectGroupKey(projectId, caseId, primaryId)
  const plan = readReportDefectGroup(key)
  if (!plan || confirmedTargetId && plan.targetId && plan.targetId !== confirmedTargetId) {
    throw new Error('Khiếm khuyết không khớp lượt liên kết đã xác nhận.')
  }
  if (running.has(key)) throw new Error('Đang xử lý lượt liên kết này.')
  running.add(key)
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
    const defectId = plan.targetId
    saveReportDefectGroup(key, plan)
    const members = new Set((await caseReportService.read(caseId)).map(report => report.reportId))
    if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
    const linked: string[] = []
    const errors: Record<string, string> = {}
    let changed = false
    for (const reportId of [primaryId, ...plan.reportIds]) {
      try {
        if (!members.has(reportId)) throw new Error('Phản ánh đã rời hồ sơ.')
        const current = await surveyService.getCurrentCandidateDecision(projectId, 'REPORT', reportId)
        if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
        const isPrimary = reportId === primaryId
        if (!defectId) throw new Error('Chưa xác minh được khiếm khuyết đích. Đối chiếu yêu cầu đang chờ ở nguồn chính.')
        if (current && (current.sourceKind !== 'REPORT' || current.sourceId !== reportId ||
            current.defectId !== defectId || isPrimary && current.decision !== plan.kind)) {
          throw new Error('Xung đột: quyết định hiện hành không khớp lượt liên kết.')
        }
        if (!current && (plan.linked.includes(reportId) || isPrimary && (plan.kind === 'KEEP_NEW' || plan.linked.length > 0))) {
          throw new Error('Xung đột: phản ánh đã xác nhận trước đó hiện chưa có quyết định.')
        }
        if (isPrimary) {
          if (!current) throw new Error('Chưa xác nhận được quyết định nguồn chính.')
        } else {
          const pending = surveyService.hasPendingCandidate(projectId, reportId)
          let decision = current
          const primaryVerified = linked.includes(primaryId)
          if (!current && !primaryVerified) throw new Error('Cần xác nhận nguồn chính trước khi tiếp tục liên kết.')
          if (primaryVerified && (!current || pending && current.decision === 'LINK_EXISTING')) {
            if (reportKeepNewCommands.pending(projectId, reportId)) throw new Error('Phản ánh có lệnh ghi nhận mới đang chờ đối chiếu.')
            const expected = { targetDefectId: defectId, reason: plan.reason }
            decision = pending
              ? await surveyService.resumeCandidate(projectId, 'REPORT', reportId, expected)
              : await linkToConfirmedDefect(projectId, reportId, expected, active)
            if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
            if (decision.sourceKind !== 'REPORT' || decision.sourceId !== reportId || decision.decision !== 'LINK_EXISTING' || decision.defectId !== defectId) {
              throw new Error('Kết quả đọc lại không khớp phản ánh và khiếm khuyết.')
            }
          }
          if (!decision) throw new Error('Chưa xác nhận được quyết định phản ánh.')
          const wasLinked = plan.linked.includes(reportId)
          reportKeepNewCommands.recordReference(projectId, reportId, decision.id, decision.decision, defectId)
          if (!wasLinked) {
            plan.linked.push(reportId)
            changed = true
          }
        }
        linked.push(reportId)
        delete plan.errors[reportId]
      } catch (error) {
        if (!active()) throw error
        errors[reportId] = plan.errors[reportId] = aiApiErrorText(error)
      }
      saveReportDefectGroup(key, plan)
    }
    return { linked, errors, changed, targetId: defectId, total: plan.reportIds.length + 1 }
  } finally {
    running.delete(key)
  }
}

async function linkToConfirmedDefect(
  projectId: string,
  reportId: string,
  expected: { targetDefectId: string; reason: string },
  active: () => boolean,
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
  })
}
