import React, { useEffect, useState } from 'react'
import type { PhotoRef } from './types'
import { acceptanceService } from '../../../api/services/acceptanceService'
import { EvidencePhoto } from './EvidencePhoto'
import { beErrorText } from './acceptanceLabels'
import { groupSubmissionPhotos } from '../../(pm)/field-tasks/FieldSubmissionBlock'

/** Ảnh Trước/Sau thu nhỏ trên thẻ danh sách: đọc từ bản nộp hiện hành của hạng mục đại diện; đang tải / chưa có ảnh / lỗi (thử lại) tách bạch. */
export const PackageThumbs: React.FC<{ projectId: string; packageId: string; itemId?: string }> = ({ projectId, packageId, itemId }) => {
  const [refs, setRefs] = useState<PhotoRef[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    setRefs(null); setError('')
    if (!itemId) { setRefs([]); return }
    acceptanceService.getItemPhotoRefs(projectId, packageId, itemId)
      .then((r) => { if (alive) setRefs(r) })
      .catch((e) => { if (alive) setError(beErrorText(e)) })
    return () => { alive = false }
  }, [projectId, packageId, itemId, attempt])

  if (error) {
    return (
      <div role="alert" className="col-span-2 rounded-xl border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800 flex flex-wrap items-center justify-between gap-2">
        <span className="break-words min-w-0">Không đọc được ảnh hồ sơ: {error}</span>
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className="px-2.5 py-1 rounded-md bg-white border border-rose-300 font-semibold cursor-pointer">Thử lại</button>
      </div>
    )
  }
  if (!refs) return <p role="status" className="col-span-2 text-[11px] text-slate-600">Đang tải ảnh…</p>
  if (!refs.length) return <p className="col-span-2 text-[11px] text-slate-600">Chưa có ảnh trong bản nộp hiện hành.</p>

  return <>
    {groupSubmissionPhotos(refs).map(({ role, label, files }) => {
      return <section key={role} aria-label={label} data-evidence-purpose={role} className={role === 'MEASUREMENT' || role === 'UNKNOWN' ? 'col-span-2 space-y-1' : 'space-y-1'}>
        <h3 className="text-[11px] text-slate-700">{label}</h3>
        {files.map(ref => <div key={ref.fileId} className="w-full h-24 rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
          <EvidencePhoto projectId={projectId} photo={ref} alt={label} />
        </div>)}
      </section>
    })}
  </>
}
export default PackageThumbs
