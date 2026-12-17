import { apiClient } from '../client'

export type PolicyMode = 'CONDITIONAL' | 'NORMAL_ONLY' | 'OBSERVE'

export interface PolicyRule {
  code: string
  mode: PolicyMode
  checkIds?: string[] | null
  methodRef?: string | null
  maxOpeningMmExclusive?: string | null
  maxLengthMm?: number | null
  maxWidthMm?: number | null
  maxDepthMm?: number | null
  maxVolumeM3?: string | null
}

export interface PolicyMethod { ref: string; text: string }

export interface PolicyDraftInput {
  baseRevisionId: string | null
  rules: PolicyRule[]
  methods: PolicyMethod[]
  validUntil: string | null
}

export interface PolicyDraft extends PolicyDraftInput { draftId: string; version: string }
export interface PolicyRevision extends Omit<PolicyDraftInput, 'baseRevisionId'> {
  revisionId: string
  revisionNo: number
  effectiveAt: string
}

export interface PolicyCurrent {
  projectId: string
  ready: boolean
  missingCodes: string[]
  current: PolicyRevision | null
  version: string
  latestDraftId: string | null
  headRevisionId: string | null
  editLocked: boolean
  lockReason: string | null
}

export interface PublishPolicyInput { baseRevisionId: string | null; reason: string }

const policyPath = (projectId: string) => '/projects/' + encodeURIComponent(projectId) + '/fast-track-policies'
const draftPath = (projectId: string, draftId: string) => policyPath(projectId) + '/drafts/' + encodeURIComponent(draftId)

function sameId(actual: string | undefined, expected: string) {
  return actual?.toLowerCase() === expected.toLowerCase()
}

export const projectFastTrackPolicyService = {
  async current(projectId: string, signal?: AbortSignal) {
    const { data } = await apiClient.get<PolicyCurrent>(policyPath(projectId) + '/current', { signal })
    if (!sameId(data?.projectId, projectId) || !Array.isArray(data.missingCodes) || typeof data.editLocked !== 'boolean'
      || typeof data.ready !== 'boolean' || (data.ready && !data.current?.revisionId)) {
      throw new Error('Thông tin chính sách hiện hành không hợp lệ.')
    }
    return data
  },

  async createDraft(projectId: string, { body, key }: { body: PolicyDraftInput; key: string }) {
    const { data } = await apiClient.post<{ draftId: string; version: string; missingCodes: string[] }>(
      policyPath(projectId) + '/drafts', body, { headers: { 'Idempotency-Key': key } },
    )
    if (!data?.draftId) throw new Error('Biên nhận lưu nháp thiếu mã bản nháp.')
    return data
  },

  async draft(projectId: string, draftId: string, signal?: AbortSignal) {
    const { data, headers } = await apiClient.get<PolicyDraft>(draftPath(projectId, draftId), { signal })
    if (!sameId(data?.draftId, draftId) || !Array.isArray(data.rules) || !Array.isArray(data.methods)) {
      throw new Error('Thông tin bản nháp không hợp lệ.')
    }
    const etag = typeof headers.etag === 'string' && /^"[^"\r\n]+"$/.test(headers.etag) ? headers.etag : undefined
    return { draft: data, etag }
  },

  async publish(projectId: string, draftId: string, { body, key, etag }: { body: PublishPolicyInput; key: string; etag?: string }) {
    if (!etag) throw new Error('Cần đọc lại phiên bản bản nháp trước khi phát hành.')
    const { data } = await apiClient.post<Pick<PolicyRevision, 'revisionId' | 'revisionNo' | 'effectiveAt'> & { version: string }>(
      draftPath(projectId, draftId) + '/publish', body, { headers: { 'Idempotency-Key': key, 'If-Match': etag } },
    )
    if (!data?.revisionId) throw new Error('Biên nhận phát hành thiếu mã phiên bản.')
    return data
  },

  async revision(projectId: string, revisionId: string, signal?: AbortSignal) {
    const { data } = await apiClient.get<PolicyRevision>(
      policyPath(projectId) + '/revisions/' + encodeURIComponent(revisionId), { signal },
    )
    if (!sameId(data?.revisionId, revisionId) || !Array.isArray(data.rules) || !Array.isArray(data.methods)) {
      throw new Error('Thông tin phiên bản chính sách không hợp lệ.')
    }
    return data
  },
}
