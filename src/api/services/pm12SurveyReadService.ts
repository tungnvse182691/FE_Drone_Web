import { readPm12, type SurveyPlanSummary, type SurveyTaskSummary } from '../pm12'
import { surveyPlanningService, type SurveyProject, type SurveyRecord } from './surveyPlanningService'

export interface SurveyReadFilters {
  search?: string
  routeVersionId?: string
  stationM?: number
}

export async function readSurveyMissions(projects: SurveyProject[], filters: SurveyReadFilters, signal: AbortSignal) {
  const routeVersions: Record<string, string[]> = {}
  // Keep the existing calendar, lineage and display projection over the PM12 summaries.
  const reader = {
    ...surveyPlanningService,
    async readRecords(projectId: string, kind: SurveyRecord['recordKind']): Promise<SurveyRecord[]> {
      const operation = kind === 'PLAN' ? 'ReadProjectsSurveyPlans' : 'ReadProjectsSurveyTasks'
      const records: SurveyRecord[] = []
      const seenIds = new Set<string>(), seenCursors = new Set<string>()
      let cursor: string | undefined
      do {
        signal.throwIfAborted()
        const page = await readPm12(operation, { ...filters, projectId, limit: 100, cursor }, signal)
        signal.throwIfAborted()
        for (const row of page.items ?? []) {
          const task = kind === 'TASK' ? row as SurveyTaskSummary : undefined
          const plan = kind === 'PLAN' ? row as SurveyPlanSummary : undefined
          if (!row.id || row.projectId !== projectId || !row.status || !row.version || (task && !task.operatorId)) {
            throw new Error('Danh sách khảo sát thiếu mã, dự án, trạng thái hoặc phiên bản.')
          }
          if (seenIds.has(row.id)) throw new Error('Danh sách khảo sát có bản ghi trùng giữa các trang.')
          seenIds.add(row.id)
          for (const scope of row.scopeSummary ?? []) {
            if (!scope.routeVersionId) continue
            const versions = routeVersions[projectId] ??= []
            if (!versions.includes(scope.routeVersionId)) versions.push(scope.routeVersionId)
          }
          records.push({ ...row, id: row.id, projectId, status: row.status, version: row.version, recordKind: kind,
            plannedAt: plan?.plannedAt, surveyType: row.surveyType ?? undefined })
        }
        cursor = page.nextCursor ?? undefined
        if (cursor) {
          if (seenCursors.has(cursor)) throw new Error('Trang khảo sát bị lặp.')
          seenCursors.add(cursor)
        }
      } while (cursor)
      return records
    },
  }
  const missions = await reader.missions(projects, signal)
  return { missions, routeVersions }
}
