import { apiClient } from '../client'
import { verifiedVersionEtag } from '../versionEtag'
import { useAuthStore } from '../../store/authStore'
import type { RoadCoverageReadFact } from './fastTrackService'
export interface WarrantyInput {scope:'PROJECT'|'ROAD_SECTION';roadSectionId:string|null;handoverDocumentId:string|null;sourceDocumentId:string;handoverDate:string;warrantyStartDate:string;warrantyEndDate:string;terms:string|null}
interface WarrantyBody extends WarrantyInput {operationId:string;status:'ACTIVE';retainedValue:null}
interface Receipt extends WarrantyBody {warrantyId:string;projectId:string}
interface Intent {body:WarrantyBody;receipt?:Receipt}
export interface WarrantySources {warranties:Array<{warrantyId:string;roadSectionId?:string|null;handoverDocumentId?:string|null;handoverDate?:string;warrantyStartDate?:string;warrantyEndDate?:string;status?:string;scope?:string}>;roads:Array<{roadSectionId:string;code:string;name?:string}>;coverage:RoadCoverageReadFact}
export const warrantySourceUnavailable = 'Máy chủ chưa có danh mục tệp nguồn bảo hành để lập hồ sơ mới.'
export const warrantyReceiptUnavailable = 'Yêu cầu đã lưu chưa có biên nhận. Máy chủ chưa hỗ trợ tra cứu theo mã yêu cầu.'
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
  async reconcile(p:string){
    const s=useAuthStore.getState(),epoch=s.authEpoch,storage=key(p)
    if(s.user?.role!=='SUPERVISOR')throw new Error('Chỉ Giám sát được đối chiếu yêu cầu bảo hành đã gửi.')
    if(running.has(storage))throw new Error('Đang đối chiếu bảo hành.')
    const active=()=>{if(epoch!==useAuthStore.getState().authEpoch || storage!==key(p))throw new Error('Phiên bảo hành đã đổi; giữ tiến độ tài khoản cũ.')}
    const held=this.pending(p)
    if(!held)throw new Error(warrantySourceUnavailable)
    if(!held.receipt)throw new Error(warrantyReceiptUnavailable)
    running.add(storage)
    try{
      const receipt=held.receipt,body=held.body
      if(!receipt.warrantyId || receipt.projectId!==p || Object.entries(body).some(([k,v])=>k!=='operationId' && JSON.stringify((receipt as any)[k])!==JSON.stringify(v)))throw new Error('Biên nhận bảo hành không khớp yêu cầu đã lưu.')
      const result=await this.read(p);active()
      if(!result.coverage.sources.some(r=>r.kind==='WARRANTY' && r.id===receipt.warrantyId && r.fileId===body.sourceDocumentId && r.from===body.warrantyStartDate && r.to===body.warrantyEndDate))throw new Error('Đã nhận biên nhận nhưng chưa GET được nguồn bảo hành hiệu lực đúng tệp/ngày; không tạo lại.')
      localStorage.removeItem(storage);return {receipt,sources:result}
    }finally{running.delete(storage)}
  }
}
