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

export async function linkReportSources(projectId: string, caseId: string, primaryId: string, defectId: string) {
  const { user, authEpoch } = useAuthStore.getState()
  if (user?.role !== RoleCode.PROJECT_MANAGER) throw new Error('Chỉ PM được liên kết phản ánh.')
  const active = () => useAuthStore.getState().authEpoch === authEpoch
  const key = reportDefectGroupKey(projectId, caseId, primaryId)
  const plan = readReportDefectGroup(key)
  if (!plan || plan.targetId && plan.targetId !== defectId) throw new Error('Khiếm khuyết không khớp lượt liên kết đã xác nhận.')
  if (running.has(key)) throw new Error('Đang xử lý lượt liên kết này.')
  running.add(key)
  try {
    if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
    plan.targetId = defectId
    saveReportDefectGroup(key, plan)
    const members = new Set((await caseReportService.read(caseId)).map(report => report.reportId))
    if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
    if (!members.has(primaryId)) throw new Error('Phản ánh nguồn chính đã rời hồ sơ.')
    for (const reportId of plan.reportIds) {
      if (plan.linked.includes(reportId)) continue
      try {
        if (!members.has(reportId)) throw new Error('Phản ánh đã rời hồ sơ.')
        const current = await surveyService.getCurrentCandidateDecision(projectId, 'REPORT', reportId)
        if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
        if (current && current.defectId !== defectId) throw new Error('Phản ánh đã có quyết định khác.')
        const pending = surveyService.hasPendingCandidate(projectId, reportId)
        if (pending || !current) {
          if (reportKeepNewCommands.pending(projectId, reportId)) throw new Error('Phản ánh có lệnh ghi nhận mới đang chờ đối chiếu.')
          const expected = { targetDefectId: defectId, reason: plan.reason }
          const decision = pending
            ? await surveyService.resumeCandidate(projectId, 'REPORT', reportId, expected)
            : await linkToConfirmedDefect(projectId, reportId, expected, active)
          if (!active()) throw new Error('Phiên liên kết phản ánh đã thay đổi.')
          if (decision.sourceKind !== 'REPORT' || decision.sourceId !== reportId || decision.decision !== 'LINK_EXISTING' || decision.defectId !== defectId) {
            throw new Error('Kết quả đọc lại không khớp phản ánh và khiếm khuyết.')
          }
          reportKeepNewCommands.recordReference(projectId, reportId, decision.id, decision.decision, defectId)
        } else {
          reportKeepNewCommands.recordReference(projectId, reportId, current.id, current.decision, defectId)
        }
        plan.linked.push(reportId)
        delete plan.errors[reportId]
      } catch (error) {
        if (!active()) throw error
        plan.errors[reportId] = aiApiErrorText(error)
      }
      saveReportDefectGroup(key, plan)
    }
    return plan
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
