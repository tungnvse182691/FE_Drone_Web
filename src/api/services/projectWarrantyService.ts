import { apiClient } from '../client'
import { verifiedVersionEtag } from '../versionEtag'
import { useAuthStore } from '../../store/authStore'
import type { RoadCoverageReadFact } from './fastTrackService'
export interface WarrantyInput {scope:'PROJECT'|'ROAD_SECTION';roadSectionId:string|null;handoverDocumentId:string|null;sourceDocumentId:string;handoverDate:string;warrantyStartDate:string;warrantyEndDate:string;terms:string|null}
interface WarrantyBody extends WarrantyInput {operationId:string;status:'ACTIVE';retainedValue:null}
interface Receipt extends Omit<WarrantyBody, 'operationId'> {warrantyId:string;projectId:string}
interface Intent {body:WarrantyBody;receipt?:Receipt|null}
export interface WarrantySources {warranties:Array<{warrantyId:string;roadSectionId?:string|null;handoverDocumentId?:string|null;handoverDate?:string;warrantyStartDate?:string;warrantyEndDate?:string;status?:string;scope?:string}>;roads:Array<{roadSectionId:string;code:string;name?:string}>;coverage:RoadCoverageReadFact}
const day = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value

export function warrantyHandovers(coverage: RoadCoverageReadFact | undefined) {
  return (coverage?.sources ?? []).flatMap(source => {
    const { kind, id, fileId, from, provenance } = source
    return kind === 'HANDOVER' && id && fileId && from && day(from) &&
      (provenance === 'SOURCE_NOT_EXTERNALLY_VERIFIED' || provenance === 'REAL_SOURCE')
      ? [{ id, fileId, date: from }] : []
  })
}
const running=new Set<string>()
function identity(project:string){const s=useAuthStore.getState();if(!s.user || !s.isAuthenticated)throw new Error('Chưa có phiên đọc hồ sơ bảo hành.');return `${s.user.id}:${s.user.role}:${project}`}
const key=(p:string)=>`rg_warranty:${identity(p)}`
export const projectWarrantyService={
  pending(p:string):Intent|null {const raw=localStorage.getItem(key(p));if(!raw)return null;const c=JSON.parse(raw);if(!c.body?.operationId || c.body.status!=='ACTIVE')throw new Error('Journal bảo hành chưa đúng contract; giữ nguyên để đối chiếu.');return c},
  async readWorkPackage(p: string, signal?: AbortSignal): Promise<Pick<WarrantySources, 'warranties' | 'roads'>> {
    const { data } = await apiClient.get(`/projects/${p}/work-package`, { signal })
    if (data?.projectId !== p || !Array.isArray(data.roadSections) || !Array.isArray(data.warranties)) {
      throw new Error('Nguồn bảo hành sai dự án hoặc cấu trúc.')
    }
    return { warranties: data.warranties, roads: data.roadSections }
  },
  async readCoverage(p: string, signal?: AbortSignal): Promise<RoadCoverageReadFact> {
    const { data, headers } = await apiClient.get<RoadCoverageReadFact>(`/projects/${p}/road-coverage`, { signal })
    if (data?.projectId !== p || !Array.isArray(data.sources) || !verifiedVersionEtag(headers.etag, data.version)) {
      throw new Error('Nguồn độ phủ sai dự án, cấu trúc hoặc ETag.')
    }
    return data
  },
  async read(p:string,signal?:AbortSignal):Promise<WarrantySources>{
    const scope=identity(p),epoch=useAuthStore.getState().authEpoch
    const [work,coverage]=await Promise.all([this.readWorkPackage(p,signal),this.readCoverage(p,signal)])
    if(signal?.aborted || epoch!==useAuthStore.getState().authEpoch || identity(p)!==scope)throw new Error('Phiên hồ sơ bảo hành đã đổi.')
    return {...work,coverage}
  },
  async submit(p: string, input?: WarrantyInput) {
    const { user, authEpoch } = useAuthStore.getState()
    if (user?.role !== 'SUPERVISOR') throw new Error('Chỉ Giám sát được lập và đối chiếu hồ sơ bảo hành.')
    const storage = key(p)
    if (running.has(storage)) throw new Error('Đang xử lý bảo hành.')
    const active = () => {
      if (authEpoch !== useAuthStore.getState().authEpoch || storage !== key(p)) {
        throw new Error('Phiên bảo hành đã đổi. Yêu cầu được giữ trong tài khoản ban đầu.')
      }
    }
    let held = this.pending(p)
    if (input && held) throw new Error('Hãy tiếp tục yêu cầu bảo hành đang chờ.')
    if (!input && !held) throw new Error('Không có yêu cầu bảo hành đang chờ trong tài khoản và dự án này.')

    running.add(storage)
    try {
      const draft = held?.body ?? input
      if (draft && held?.receipt === undefined) {
        const facts = input ? await this.read(p) : null
        const coverage = facts?.coverage ?? await this.readCoverage(p)
        active()
        const handover = warrantyHandovers(coverage).find(source =>
          source.id === draft.handoverDocumentId && source.fileId === draft.sourceDocumentId)
        if (!handover) throw new Error('Nguồn bảo hành chưa khớp tệp của hồ sơ bàn giao đã chấp nhận trong dự án.')

        if (!held && input && facts) {
          if (input.handoverDate !== handover.date || !day(input.warrantyStartDate) || !day(input.warrantyEndDate) ||
            input.warrantyStartDate < input.handoverDate || input.warrantyEndDate < input.warrantyStartDate ||
            (input.terms?.length ?? 0) > 2000) {
            throw new Error('Kiểm tra ngày bàn giao, thời hạn và điều khoản bảo hành.')
          }
          if (input.scope === 'ROAD_SECTION'
            ? !facts.roads.some(road => road.roadSectionId === input.roadSectionId)
            : input.scope !== 'PROJECT' || input.roadSectionId !== null) {
            throw new Error('Chọn phạm vi dự án hoặc tuyến thuộc dự án.')
          }
          if (this.pending(p)) throw new Error('Hãy tiếp tục yêu cầu bảo hành đang chờ.')
          held = { body: { ...input, status: 'ACTIVE', retainedValue: null, operationId: crypto.randomUUID() } }
          localStorage.setItem(storage, JSON.stringify(held))
        } else if (held) {
          const latest = this.pending(p)
          if (latest?.body.operationId !== held.body.operationId) {
            throw new Error('Yêu cầu đang chờ đã thay đổi. Hãy đọc lại hồ sơ bảo hành.')
          }
          held = latest
        }
      }

      if (!held) throw new Error('Thiếu yêu cầu bảo hành đã lưu.')
      const { body } = held
      if (held.receipt === undefined) {
        const { data } = await apiClient.post<Receipt>(`/projects/${p}/warranties`, body)
        held.receipt = data ?? null
        active()
        const latest = this.pending(p)
        if (latest?.body.operationId === body.operationId && latest.receipt === undefined) {
          localStorage.setItem(storage, JSON.stringify(held))
        }
      }

      const { receipt } = held
      const { operationId, ...expected } = body
      if (!receipt?.warrantyId || receipt.projectId !== p ||
        Object.entries(expected).some(([field, value]) => receipt[field as keyof typeof expected] !== value)) {
        throw new Error('Biên nhận bảo hành không khớp yêu cầu đã lưu.')
      }
      const result = await this.read(p)
      active()
      if (!result.coverage.sources.some(source => source.kind === 'WARRANTY' && source.id === receipt.warrantyId &&
        source.fileId === body.sourceDocumentId && source.from === body.warrantyStartDate && source.to === body.warrantyEndDate)) {
        throw new Error('Đã nhận biên nhận nhưng chưa GET được nguồn bảo hành hiệu lực đúng tệp và ngày.')
      }
      if (this.pending(p)?.body.operationId === body.operationId) localStorage.removeItem(storage)
      return { receipt, sources: result }
    } finally {
      running.delete(storage)
    }
  }
}
