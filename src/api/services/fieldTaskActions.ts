import { isAxiosError } from 'axios'
import { useAuthStore } from '../../store/authStore'
import { apiClient } from '../client'
import { fieldTaskReadService } from './fieldTaskReadService'

export type TaskAction = 'assign' | 'reassign' | 'cancel'
export interface TaskActionInput {
  reason: string
  /** Bắt buộc với assign/reassign (Crew nhận việc). */
  assignedToUserId?: string
  /** Chỉ cần khi nhiệm vụ đã bắt đầu (BE: handover_facts_required). */
  handover?: { performedPortionState: 'NONE' | 'PARTIAL' | 'CAPTURED_INTAKE' | 'UNKNOWN'; summary: string }
}

const quote = (v: string) => (v.startsWith('"') ? v : `"${v}"`)

type TaskCommand = {
  fingerprint: string; action: TaskAction; body: Record<string, unknown>; version: string; key: string
  receipt?: { id?: string; projectId?: string; version?: string; assignmentId?: string | null }
}
export class FieldTaskReadbackPending extends Error {}
const pendingWrites = new Set<string>()
const keyFor = (projectId: string, taskId: string) => `rg_field_action_${useAuthStore.getState().user?.id}_${projectId}_${taskId}`

export const fieldTaskActions = {
  hasPending(projectId: string, taskId: string) {
    return sessionStorage.getItem(keyFor(projectId, taskId)) !== null
  },
  async resume(projectId: string, taskId: string) {
    const raw = sessionStorage.getItem(keyFor(projectId, taskId))
    if (!raw) throw new Error('Chưa có yêu cầu đang chờ.')
    const command = JSON.parse(raw) as TaskCommand
    if (!['assign', 'reassign', 'cancel'].includes(command.action)) throw new Error('Yêu cầu đã lưu không hợp lệ.')
    return this.run(projectId, taskId, command.action, {reason: ''}, true)
  },
  /**
   * PM giao/giao lại/hủy nhiệm vụ đo hiện trường (MEASURE_ONLY):
   * POST /projects/{projectId}/field-inspection-tasks/{taskId}/{assign|reassign|cancel}
   * Header: Idempotency-Key, If-Match = version nhiệm vụ. BE từ chối nhiệm vụ sửa chữa (repair_binding_required).
   */
  async run(projectId: string, taskId: string, action: TaskAction, input: TaskActionInput, resume = false) {
    if (!resume && !input.reason.trim()) throw new Error('Cần nhập lý do.')
    if (!resume && input.reason.trim().length > 2000) throw new Error('Lý do không được vượt quá 2000 ký tự.')
    if (!resume && action !== 'cancel' && !input.assignedToUserId) throw new Error('Chọn Crew nhận việc.')
    const { user, authEpoch } = useAuthStore.getState()
    if (user?.role !== 'PROJECT_MANAGER') throw new Error('Bạn không có quyền cập nhật nhiệm vụ.')
    const active = () => {
      const state = useAuthStore.getState()
      if (state.authEpoch !== authEpoch || state.user?.id !== user.id) throw new Error('Phiên làm việc đã thay đổi.')
    }
    const storage = keyFor(projectId, taskId)
    if (pendingWrites.has(storage)) throw new Error('Yêu cầu đang được xử lý.')
    pendingWrites.add(storage)
    try {
      const saved = sessionStorage.getItem(storage)
      if (resume && !saved) throw new Error('Chưa có yêu cầu đang chờ.')
      const fingerprint = JSON.stringify([action, input.reason.trim(), action === 'cancel' ? null : input.assignedToUserId || null, input.handover ?? null])
      const command = saved ? JSON.parse(saved) as TaskCommand : await (async () => {
        const task = await fieldTaskReadService.detail(projectId, taskId)
        if (!task.version) throw new Error('BE không trả version của nhiệm vụ.')
        const body: Record<string, unknown> = { reason: input.reason.trim() }
        if (action !== 'cancel') body.assignedToUserId = input.assignedToUserId
        if (task.firstStartOriginId) {
          if (!input.handover || !input.handover.summary.trim()) throw new Error('Nhiệm vụ đã bắt đầu: cần nhập tóm tắt bàn giao phần việc đã làm.')
          if (!['NONE', 'PARTIAL', 'CAPTURED_INTAKE', 'UNKNOWN'].includes(input.handover.performedPortionState)) throw new Error('Chọn tình trạng công việc thực tế.')
          if (input.handover.summary.trim().length > 2000) throw new Error('Nội dung bàn giao không được vượt quá 2000 ký tự.')
          if (input.handover.performedPortionState === 'CAPTURED_INTAKE') {
            if (!task.latestSubmissionId) throw new Error('Nhiệm vụ chưa có bản nộp hợp lệ.')
            await fieldTaskReadService.submission(projectId, taskId, task.latestSubmissionId)
          }
          body.handover = {
            performedPortionState: input.handover.performedPortionState,
            summary: input.handover.summary.trim(),
            startOriginId: task.firstStartOriginId,
            submissionIds: task.latestSubmissionId ? [task.latestSubmissionId] : [],
            recipientUserId: action === 'cancel' ? null : input.assignedToUserId,
          }
        }
        active()
        return { fingerprint, action, body, version: task.version, key: crypto.randomUUID() } as TaskCommand
      })()
      if (!command.key || !command.version || command.action !== action || !resume && command.fingerprint !== fingerprint) {
        throw new Error('Hãy đối chiếu yêu cầu đang chờ với nội dung ban đầu.')
      }
      if (!saved) sessionStorage.setItem(storage, JSON.stringify(command))
      if (!command.receipt) {
        try {
          const response = await apiClient.post(`/projects/${projectId}/field-inspection-tasks/${taskId}/${action}`, command.body, {
            headers: { 'Idempotency-Key': command.key, 'If-Match': quote(command.version) },
            transformRequest: [(data: unknown) => { active(); return JSON.stringify(data) }],
          })
          command.receipt = { id: response.data?.id, projectId: response.data?.projectId, version: response.data?.version, assignmentId: response.data?.assignmentId }
          sessionStorage.setItem(storage, JSON.stringify(command))
        } catch (error) {
          // The server checks for an existing success receipt before this business rejection.
          if (action === 'reassign' && isAxiosError(error) && error.response?.status === 409 &&
            error.response.data?.code === 'field_submission_review_required') sessionStorage.removeItem(storage)
          throw error
        }
      }
      active()
      if (command.receipt.id !== taskId || command.receipt.projectId !== projectId || !command.receipt.version) {
        throw new Error('Chưa xác minh được biên nhận nhiệm vụ.')
      }
      const current = await fieldTaskReadService.detail(projectId, taskId)
      active()
      const exactVersion = current.version === command.receipt.version
      if (!exactVersion && action === 'reassign' && command.receipt.assignmentId) {
        const assignmentId = command.receipt.assignmentId
        const history = await fieldTaskReadService.history(projectId, taskId)
        active()
        if (!history.assignments.some(row => row.id === assignmentId && row.assignedToUserId === command.body.assignedToUserId) ||
          !history.events.some(row => row.kind === 'REASSIGNED' && row.assignmentId === assignmentId && row.actorId === user.id)) {
          throw new FieldTaskReadbackPending()
        }
      } else if (!exactVersion || (action !== 'cancel' && current.assignedToUserId !== command.body.assignedToUserId) ||
        (action === 'cancel' && String(current.status).toUpperCase() !== 'CANCELLED')) {
        throw new FieldTaskReadbackPending()
      }
      sessionStorage.removeItem(storage)
      return current
    } finally {
      pendingWrites.delete(storage)
    }
  },

  /**
   * PM quyết định xử lý nhiệm vụ đo bị ảnh hưởng bởi thay đổi hình học:
   * POST /projects/{p}/field-inspection-tasks/{t}/location-impact-decisions (Idempotency-Key, If-Match = version nhiệm vụ).
   * action: VERIFY | CONTINUE | STOP | REASSIGN; REASSIGN cần Crew nhận; nhiệm vụ đã bắt đầu cần handover.
   */
  async locationImpact(projectId: string, taskId: string, input: { impactId: string; action: 'VERIFY' | 'CONTINUE' | 'STOP' | 'REASSIGN'; reason: string; assignedToUserId?: string; handover?: TaskActionInput['handover'] }) {
    const { user, authEpoch } = useAuthStore.getState()
    if (user?.role !== 'PROJECT_MANAGER') throw new Error('Bạn không có quyền cập nhật nhiệm vụ.')
    const active = () => {
      const current = useAuthStore.getState()
      if (current.authEpoch !== authEpoch || current.user?.id !== user.id || current.user?.role !== user.role) {
        throw new Error('Phiên làm việc đã thay đổi.')
      }
    }
    if (!input.impactId) throw new Error('Chọn đánh giá ảnh hưởng hình học.')
    if (!input.reason.trim()) throw new Error('Cần nhập lý do.')
    if (input.action === 'REASSIGN' && !input.assignedToUserId) throw new Error('Chọn Crew nhận việc.')
    const task = await fieldTaskReadService.detail(projectId, taskId)
    if (!task.version) throw new Error('BE không trả version của nhiệm vụ.')
    const body: Record<string, unknown> = { impactId: input.impactId, action: input.action, reason: input.reason.trim() }
    if (input.action === 'REASSIGN') body.assignedToUserId = input.assignedToUserId
    if (task.firstStartOriginId && (input.action === 'REASSIGN' || input.action === 'STOP')) {
      if (!input.handover || !input.handover.summary.trim()) throw new Error('Nhiệm vụ đã bắt đầu: cần nhập tóm tắt bàn giao phần việc đã làm.')
      body.handover = {
        performedPortionState: input.handover.performedPortionState,
        summary: input.handover.summary.trim(),
        startOriginId: task.firstStartOriginId,
        submissionIds: task.latestSubmissionId ? [task.latestSubmissionId] : [],
        recipientUserId: input.action === 'REASSIGN' ? input.assignedToUserId : null,
      }
    }
    active()
    return (await apiClient.post(`/projects/${projectId}/field-inspection-tasks/${taskId}/location-impact-decisions`, body, { headers: { 'Idempotency-Key': crypto.randomUUID(), 'If-Match': quote(task.version) }, transformRequest: [(data: unknown) => { active(); return JSON.stringify(data) }] })).data
  },
}
