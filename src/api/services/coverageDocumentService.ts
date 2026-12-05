import { isAxiosError } from 'axios'
import { apiClient } from '../client'
import { runOfficeWrite } from '../officeWarmup'
import { verifiedVersionEtag } from '../versionEtag'
import { readUploadPartUrl } from './uploadPartUrl'
import { fastTrackStorage } from './fastTrackJournal'
import { useAuthStore } from '../../store/authStore'
import type { RoadCoverageReadFact } from './fastTrackService'

interface Session { id:string;fileId:string;status:string;partSizeBytes:number;version:string }
interface UploadJournal {
  body:{purpose:string;projectId:string;targetId:string|null;fileName:string;mediaType:string;sizeBytes:number;checksumSha256:string}
  key:string;receipt?:Session;parts:Array<{partNumber:number;eTag:string}>;leases:Record<number,string>
  complete?:{key:string;etag:string;body:{parts:Array<{partNumber:number;eTag:string}>;checksumSha256:string};receipt?:Session}
}
const running=new Set<string>()
const uploadSlot = 'maintenance-basis-upload'
export const coverageDocumentService={
  pending(project:string):UploadJournal|null {return JSON.parse(localStorage.getItem(fastTrackStorage(project,uploadSlot)) || 'null')},
  async upload(project:string,file:File) {
    const actor=useAuthStore.getState(),epoch=actor.authEpoch
    if(actor.user?.role !== 'SUPERVISOR')throw new Error('Chỉ Giám sát được tải tài liệu bảo trì.')
    const key=fastTrackStorage(project,uploadSlot),active=()=>{if(useAuthStore.getState().authEpoch!==epoch)throw new Error('Phiên đã đổi; giữ tiến độ của tài khoản cũ.')}
    if(running.has(key))throw new Error('Tệp đang được đối chiếu.')
    running.add(key)
    try {
      if(file.type !== 'application/pdf' || !file.size || file.size > 20 * 1024 * 1024)throw new Error('Chọn tệp PDF có nội dung, tối đa 20 MiB.')
      const bytes=new Uint8Array(await file.arrayBuffer()),sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');active()
      const body={purpose:'MAINTENANCE_BASIS',projectId:project,targetId:project,fileName:file.name,mediaType:file.type,sizeBytes:file.size,checksumSha256:sha}
      let held=this.pending(project)
      if(held && JSON.stringify(held.body)!==JSON.stringify(body))throw new Error('Chọn lại đúng tệp của phiên tải đang chờ; không đổi body/key.')
      if(!held){held={body,key:crypto.randomUUID(),parts:[],leases:{}};localStorage.setItem(key,JSON.stringify(held))}
      const save=()=>localStorage.setItem(key,JSON.stringify(held))
      if(!held.receipt){const r=await apiClient.post<Session>('/uploads',held.body,{headers:{'Idempotency-Key':held.key}});held.receipt=r.data;save();active()}
      if(!held.receipt?.id || !held.receipt.fileId)throw new Error('Receipt phiên tải thiếu định danh; giữ nguyên key/body để đối chiếu.')
      const read = async () => {
        const r = await apiClient.get<Session>(`/uploads/${held!.receipt!.id}`, {
          adapter: 'fetch', fetchOptions: { cache: 'no-store' },
        })
        active()
        if (r.data?.id !== held!.receipt!.id || r.data.fileId !== held!.receipt!.fileId ||
            !verifiedVersionEtag(r.headers.etag, r.data.version)) throw new Error('Không xác minh được phiên tải tài liệu.')
        if (r.data.status === 'FAILED') {
          localStorage.removeItem(key)
          throw new Error(`Tệp tài liệu chưa được xác minh (${r.data.status}).`)
        }
        return r.data
      }
      let session=await read()
      if(!held.complete && !['VERIFIED','VERIFYING'].includes(session.status)){
        if(!(session.partSizeBytes>0))throw new Error('Thiếu kích thước phần tải từ server.')
        for(let part=1;part<=Math.ceil(file.size/session.partSizeBytes);part++){
          if(held.parts.some(p=>p.partNumber===part))continue
          held.leases[part] ||= crypto.randomUUID();save()
          // A signed URL is an ephemeral capability, never stored in the journal or sent with Web/Bearer credentials.
          const url = await readUploadPartUrl(session.id, part, held.leases[part], () => {
            const key = crypto.randomUUID()
            held.leases[part] = key
            save()
            return key
          }, active)
          const partSizeBytes = session.partSizeBytes
          const response = await runOfficeWrite(() => fetch(url, {
            method: 'PUT', credentials: 'omit',
            body: bytes.subarray((part - 1) * partSizeBytes, part * partSizeBytes),
          }))
          const etag=response.headers.get('ETag');active()
          if(!response.ok || !etag)throw new Error('Chưa nhận ETag phần tải; chọn lại cùng tệp để tiếp tục đúng part.')
          held.parts.push({partNumber:part,eTag:etag});save()
        }
        session=await read();held.complete={key:crypto.randomUUID(),etag:`"${session.version}"`,body:{parts:held.parts,checksumSha256:sha}};save()
      }
      for (let attempt = 0; held.complete && !held.complete.receipt &&
           ['PENDING', 'UPLOADING'].includes(session.status); attempt++) {
        const command = held.complete
        try {
          const { data } = await apiClient.post<Session>(`/uploads/${session.id}/complete`, command.body, {
            headers: { 'Idempotency-Key': command.key, 'If-Match': command.etag },
          })
          command.receipt = data
          save()
          active()
          break
        } catch (error) {
          if (attempt || !isAxiosError<{ code?: string }>(error) || error.response?.status !== 412 ||
              error.response.data?.code !== 'auth_concurrency_conflict') throw error
          session = await read()
          if (['VERIFYING', 'VERIFIED'].includes(session.status)) break
          const etag = `"${session.version}"`
          if (!['PENDING', 'UPLOADING'].includes(session.status) || etag === command.etag) throw error
          // Backend fingerprints If-Match. Replace a rejected command only after the scoped GET verifies the new version.
          held.complete = { key: crypto.randomUUID(), etag, body: command.body }
          save()
        }
      }
      if(held.complete?.receipt && (held.complete.receipt.id!==held.receipt.id || held.complete.receipt.fileId!==held.receipt.fileId))throw new Error('Receipt hoàn tất không khớp phiên/tệp; giữ journal, chưa báo thành công.')
      for (let attempt = 0; attempt < 40 && session.status !== 'VERIFIED'; attempt++) {
        if (attempt) await new Promise(resolve => setTimeout(resolve, 1500))
        active()
        session = await read()
      }
      if(session.status!=='VERIFIED')throw new Error(`Phiên tải đang ${session.status}; chưa công bố thành nguồn. Chọn lại cùng tệp để GET đối chiếu.`)
      const {data,headers}=await apiClient.get(`/files/${session.fileId}`);active()
      if(data.id!==session.fileId || data.status!=='VERIFIED' || data.checksumSha256!==sha || data.sizeBytes!==file.size ||
        !verifiedVersionEtag(headers.etag, data.version))throw new Error('Không xác minh được thông tin tệp đã tải.')
      const coverage = await apiClient.get<RoadCoverageReadFact>(`/projects/${project}/road-coverage`)
      active()
      const etag = verifiedVersionEtag(coverage.headers.etag, coverage.data?.version)
      if (coverage.data?.projectId !== project || !etag ||
          !coverage.data.sources?.some(source => source.kind === 'MAINTENANCE_BASIS' && source.id === data.id &&
            source.fileId === data.id && source.provenance === 'SOURCE_NOT_EXTERNALLY_VERIFIED' && source.version)) {
        throw new Error('Chưa đọc được tài liệu vừa tải trong nguồn căn cứ bảo trì.')
      }
      localStorage.removeItem(key)
      return { id: session.fileId, coverage: coverage.data, etag }
    }finally{running.delete(key)}
  }
}
