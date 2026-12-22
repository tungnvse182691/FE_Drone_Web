import { apiClient } from '../client'
import { verifiedVersionEtag } from '../versionEtag'
import { readUploadPartUrl } from './uploadPartUrl'
import { useAuthStore } from '../../store/authStore'

/**
 * Tải biên bản bàn giao (PDF) lên vùng staging TRƯỚC khi tạo dự án (BE bản mới):
 * POST /projects/handover-upload-intents → POST /uploads/{id}/part-urls → PUT từng part → POST /uploads/{id}/complete → GET /uploads/{id} đến VERIFIED.
 * Trả fileId (đưa vào handoverFileIds) và ETag của phiên upload (đưa vào If-Match của POST /projects).
 * Xem deploy/fe-handoff/PM-REPAIR-READBACK-AND-WEB.md mục "Bàn giao khi tạo project mới".
 */
export const HANDOVER_MAX_BYTES = 20 * 1024 * 1024
interface Session { id: string; fileId: string; status: string; partSizeBytes: number; version: string }
export interface HandoverStaged { fileId: string; etag: string; sha256: string; sizeBytes: number; fileName: string }
export type HandoverUploadPhase =
  | 'idle'
  | 'hashing'
  | 'creating'
  | 'uploading'
  | 'completing'
  | 'verifying'
  | 'verified'
  | 'error'
export interface HandoverUploadProgress {
  phase: HandoverUploadPhase
  label: string
  uploadedParts?: number
  totalParts?: number
  fileId?: string
  status?: string
}
export function handoverFileKey(file: File | null | undefined): string {
  return file ? `${file.name}|${file.size}|${file.lastModified}` : ''
}
interface HandoverUploadJournal {
  intentKey: string
  session?: Session
  leaseKeys: Record<number, string>
  parts: Array<{ partNumber: number; eTag: string }>
  completion?: { key: string; version: string; acknowledged?: boolean }
}
const pendingUploads = new Set<string>()
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function validateHandoverFile(file: File | null | undefined): string {
  if (!file) return 'Bắt buộc đính kèm biên bản bàn giao (PDF).'
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return 'Biên bản bàn giao phải là tệp PDF.'
  if (file.size <= 0) return 'Tệp biên bản rỗng.'
  if (file.size > HANDOVER_MAX_BYTES) return 'Biên bản bàn giao tối đa 20 MiB.'
  return ''
}

export const handoverUploadService = {
  /** scope.projectId: dự án ĐÃ tồn tại (bổ sung biên bản) → POST /uploads {projectId,targetId=projectId}; không có scope → staging trước khi tạo dự án. */
  async stage(
    file: File,
    onStep?: (label: string) => void,
    scope?: { projectId: string },
    onProgress?: (progress: HandoverUploadProgress) => void,
  ): Promise<HandoverStaged> {
    const report = (progress: HandoverUploadProgress) => {
      onStep?.(progress.label)
      onProgress?.(progress)
    }
    const problem = validateHandoverFile(file)
    if (problem) throw new Error(problem)
    const st = useAuthStore.getState(), epoch = st.authEpoch, actor = st.user?.id
    const active = () => { const n = useAuthStore.getState(); if (n.authEpoch !== epoch || n.user?.id !== actor) throw new Error('Phiên đã thay đổi; hủy tải biên bản.') }
    report({ phase: 'hashing', label: 'Đang tính SHA-256…' })
    const bytes = new Uint8Array(await file.arrayBuffer())
    const sha = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (v) => v.toString(16).padStart(2, '0')).join('')
    active()
    const storageKey = 'rg_handover_upload:' + JSON.stringify([actor, scope?.projectId ?? null, sha, file.name, file.size])
    if (pendingUploads.has(storageKey)) throw new Error('Biên bản này đang được tải.')
    pendingUploads.add(storageKey)
    try {
      const saved = sessionStorage.getItem(storageKey)
      const journal: HandoverUploadJournal = saved ? JSON.parse(saved) : { intentKey: crypto.randomUUID(), leaseKeys: {}, parts: [] }
      const save = () => sessionStorage.setItem(storageKey, JSON.stringify(journal))
      if (!journal.session) {
        report({ phase: 'creating', label: 'Đang tạo phiên tải…' })
        save()
        const body = { purpose: 'DOCUMENT', ...(scope ? { projectId: scope.projectId, targetId: scope.projectId } : {}), fileName: file.name, mediaType: 'application/pdf', sizeBytes: file.size, checksumSha256: sha }
        journal.session = (await apiClient.post<Session>(scope ? '/uploads' : '/projects/handover-upload-intents', body, {
          headers: { 'Idempotency-Key': journal.intentKey },
        })).data
        save()
        active()
      }
      const created = journal.session
      if (!created?.id || !created.fileId) throw new Error('Chưa xác minh được phiên tải biên bản.')
      const uploadPath = '/uploads/' + created.id
      const read = async () => {
        const r = await apiClient.get<Session>(uploadPath, {
          adapter: 'fetch',
          fetchOptions: { cache: 'no-store' },
        })
        active()
        const etag = verifiedVersionEtag(r.headers.etag, r.data?.version)
        if (r.data?.id !== created.id || r.data.fileId !== created.fileId || !etag) throw new Error('Chưa xác minh được phiên tải biên bản.')
        return { data: r.data, etag }
      }
      const unsuccessful = (status: string) => ['FAILED', 'REJECTED', 'EXPIRED', 'CANCELLED'].includes(status)
      let snapshot = await read()
      const session = snapshot.data
      if (unsuccessful(session.status)) throw new Error('Phiên tải biên bản đã kết thúc mà chưa xác minh được tệp.')
      if (!journal.completion && !['VERIFYING', 'VERIFIED'].includes(session.status)) {
        if (!Number.isSafeInteger(session.partSizeBytes) || session.partSizeBytes <= 0) throw new Error('Chưa xác minh được kích thước phần tải.')
        const total = Math.ceil(file.size / session.partSizeBytes)
        for (let part = 1; part <= total; part++) {
          if (journal.parts.some(savedPart => savedPart.partNumber === part)) continue
          report({ phase: 'uploading', label: 'Đang tải lên (' + part + '/' + total + ')…', uploadedParts: part - 1, totalParts: total, fileId: created.fileId, status: session.status })
          journal.leaseKeys[part] ||= crypto.randomUUID()
          save()
          const url = await readUploadPartUrl(created.id, part, journal.leaseKeys[part], () => {
            const key = crypto.randomUUID()
            journal.leaseKeys[part] = key
            save()
            return key
          }, active)
          let response: Response
          try {
            response = await fetch(url, {
              method: 'PUT', credentials: 'omit',
              body: bytes.subarray((part - 1) * session.partSizeBytes, part * session.partSizeBytes),
            })
          } catch {
            active()
            throw new Error('Không kết nối được kho lưu trữ. Chọn lại cùng biên bản để tiếp tục.')
          }
          active()
          const eTag = response.headers.get('ETag')
          if (!response.ok) throw new Error('Kho lưu trữ từ chối phần tải biên bản. Chọn lại cùng tệp để tiếp tục.')
          if (!eTag) throw new Error('Chưa xác minh được phần biên bản vừa tải.')
          journal.parts.push({ partNumber: part, eTag })
          save()
          report({ phase: 'uploading', label: 'Đã tải phần ' + part + '/' + total + '…', uploadedParts: part, totalParts: total, fileId: created.fileId, status: session.status })
        }
        snapshot = await read()
        journal.completion = { key: crypto.randomUUID(), version: snapshot.data.version }
        save()
      }
      report({ phase: 'completing', label: 'Đang hoàn tất và xác minh…', fileId: created.fileId, status: snapshot.data.status })
      if (journal.completion && !journal.completion.acknowledged && !['VERIFYING', 'VERIFIED'].includes(snapshot.data.status)) {
        await apiClient.post(uploadPath + '/complete', { parts: journal.parts, checksumSha256: sha }, {
          headers: { 'Idempotency-Key': journal.completion.key, 'If-Match': '"' + journal.completion.version + '"' },
        })
        journal.completion.acknowledged = true
        save()
        active()
      }
      report({ phase: 'verifying', label: 'Đã tải lên kho lưu trữ — đang xác minh tài liệu…', fileId: created.fileId, status: snapshot.data.status })
      for (let i = 0; i < 40 && snapshot.data.status !== 'VERIFIED'; i++) {
        if (i) await sleep(1500)
        snapshot = await read()
        if (unsuccessful(snapshot.data.status)) throw new Error('Tệp biên bản chưa qua xác minh.')
        if (snapshot.data.status !== 'VERIFIED') {
          report({ phase: 'verifying', label: 'Đã tải lên kho lưu trữ — đang xác minh tài liệu…', fileId: created.fileId, status: snapshot.data.status })
        }
      }
      if (snapshot.data.status !== 'VERIFIED') throw new Error('Chưa xác minh xong biên bản. Chọn lại cùng tệp để đọc tiếp.')
      active()
      sessionStorage.removeItem(storageKey)
      report({ phase: 'verified', label: 'Biên bản đã được xác minh (VERIFIED).', fileId: created.fileId, status: 'VERIFIED' })
      return { fileId: created.fileId, etag: snapshot.etag, sha256: sha, sizeBytes: file.size, fileName: file.name }
    } finally {
      pendingUploads.delete(storageKey)
    }

  },
}

export interface HandoverDocumentRow { id: string; documentNo?: string | null; handoverDate?: string | null; fileId: string | null; version: string; isMapped: boolean; canAttachFile: boolean }

/** GET /projects/{p}/handover-documents (chỉ Supervisor): kiểm kê TOÀN BỘ hồ sơ bàn giao, kể cả hồ sơ thiếu tệp. items rỗng = chưa có hồ sơ. */
export async function listHandoverDocuments(projectId: string, signal?: AbortSignal): Promise<HandoverDocumentRow[]> {
  const { data } = await apiClient.get<{ projectId?: string; items?: HandoverDocumentRow[] }>(`/projects/${projectId}/handover-documents`, { signal })
  if (data?.projectId !== projectId || !Array.isArray(data.items) || data.items.some((x) => !x?.id)) throw new Error('BE trả kiểm kê hồ sơ bàn giao sai dự án/cấu trúc.')
  return data.items
}

export async function readHandoverFile(fileId: string, signal: AbortSignal) {
  const { data } = await apiClient.get<{ id: string; mediaType?: string | null; sizeBytes?: number; originalName?: string | null }>(
    `/files/${encodeURIComponent(fileId)}`, { signal },
  )
  if (data?.id !== fileId) throw new Error('Metadata trả về sai mã tệp bàn giao.')
  return data
}

export async function readHandoverContent(fileId: string, signal: AbortSignal) {
  const { data } = await apiClient.get<Blob>(`/files/${encodeURIComponent(fileId)}/content`, {
    responseType: 'blob', signal,
  })
  return data
}

/**
 * Bổ sung biên bản bàn giao cho dự án ĐÃ tồn tại (Supervisor): upload DOCUMENT gắn dự án → GET road-coverage lấy ETag tổng hợp →
 * POST /projects/{p}/handover-documents (If-Match + Idempotency-Key). Hai nhánh:
 *  - attach (existingDocumentId): {fileId, handoverDocumentId}; KHÔNG gửi documentNo/handoverDate;
 *  - tạo mới (không có existingDocumentId): {fileId, documentNo, handoverDate}.
 * Sau khi gắn đọc lại road-coverage; trả road-coverage mới.
 */
export async function attachHandoverDocument(projectId: string, file: File, input: { documentNo?: string; handoverDate?: string }, onStep?: (label: string) => void, existingDocumentId?: string) {
  if (!existingDocumentId && (!input.documentNo?.trim() || !input.handoverDate)) throw new Error('Dự án chưa có hồ sơ bàn giao: cần số hiệu văn bản và ngày bàn giao thực tế.')
  const staged = await handoverUploadService.stage(file, onStep, { projectId })
  onStep?.('Đang gắn biên bản vào hồ sơ bàn giao…')
  const cov = await apiClient.get(`/projects/${projectId}/road-coverage`)
  const etag = verifiedVersionEtag(cov.headers.etag, cov.data?.version)
  if (!etag || cov.data?.projectId !== projectId) throw new Error('Nguồn độ phủ sai dự án hoặc ETag không khớp.')
  const body: Record<string, string> = { fileId: staged.fileId }
  if (existingDocumentId) body.handoverDocumentId = existingDocumentId
  else { body.documentNo = input.documentNo!.trim(); body.handoverDate = input.handoverDate! }
  await apiClient.post(`/projects/${projectId}/handover-documents`, body, { headers: { 'Idempotency-Key': crypto.randomUUID(), 'If-Match': etag } })
  const after = await apiClient.get(`/projects/${projectId}/road-coverage`)
  if (!(after.data?.sources || []).some((x: any) => x.kind === 'HANDOVER' && x.fileId === staged.fileId)) throw new Error('Đã gửi nhưng đọc lại độ phủ chưa thấy nguồn HANDOVER có tệp vừa tải (có thể chưa đủ điều kiện nguồn); kiểm tra lại độ phủ.')
  return after.data
}
