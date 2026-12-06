import React, { useEffect, useState } from 'react'
import type { PhotoRef } from './types'
import { acceptanceService } from '../../../api/services/acceptanceService'
import { EvidencePhoto } from './EvidencePhoto'
import { groupSubmissionPhotos } from '../../(pm)/field-tasks/FieldSubmissionBlock'

function ThumbGroup({ projectId, label, files }: { projectId: string; label: string; files: PhotoRef[] }) {
  const [choice, setChoice] = useState(0)
  const photo = files[choice]
  return <>
    <div className="w-full h-28 rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
      <EvidencePhoto key={photo?.fileId} projectId={projectId} photo={photo} alt={label} />
    </div>
    {files.length > 1 && <select aria-label={`Chọn ${label.toLowerCase()}`} value={choice}
      className="rg-field w-full" onChange={e => setChoice(Number(e.target.value))}>
      {files.map((file, index) => <option key={file.fileId} value={index}>Ảnh {index + 1} / {files.length}</option>)}
    </select>}
  </>
}

interface PackageThumbsProps { projectId: string; packageId: string; itemId?: string }

export const PackageThumbs: React.FC<PackageThumbsProps> = props => {
  const [open, setOpen] = useState(false)
  return <details onClick={e => e.stopPropagation()} onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer text-xs font-semibold">Ảnh minh chứng hạng mục đại diện</summary>
    {open && <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
      <PackageThumbContent key={`${props.projectId}:${props.packageId}:${props.itemId}`} {...props} />
    </div>}
  </details>
}

function PackageThumbContent({ projectId, packageId, itemId }: PackageThumbsProps) {
  const [refs, setRefs] = useState<PhotoRef[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setRefs(null); setError('')
    if (!itemId) { setRefs([]); return }
    acceptanceService.getItemPhotoRefs(projectId, packageId, itemId, controller.signal)
      .then((r) => { if (!controller.signal.aborted) setRefs(r) })
      .catch((e) => {
        if (controller.signal.aborted) return
        console.error('Không đọc được ảnh hồ sơ nghiệm thu', e)
        setError('Không đọc được ảnh hồ sơ. Vui lòng thử lại.')
      })
    return () => controller.abort()
  }, [projectId, packageId, itemId, attempt])

  if (error) {
    return (
      <div role="alert" className="sm:col-span-2 rounded-xl border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800 flex flex-wrap items-center justify-between gap-2">
        <span className="break-words min-w-0">{error}</span>
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className="px-2.5 py-1 rounded-md bg-white border border-rose-300 font-semibold cursor-pointer">Thử lại</button>
      </div>
    )
  }
  if (!refs) return <p role="status" className="sm:col-span-2 text-[11px] text-slate-600">Đang tải ảnh…</p>
  if (!refs.length) return <p className="sm:col-span-2 text-[11px] text-slate-600">Chưa có ảnh trong bản nộp hiện hành.</p>

  return <>
    {groupSubmissionPhotos(refs).map(({ role, label, files }) => {
      return <section key={role} aria-label={label} data-evidence-purpose={role} className={role === 'MEASUREMENT' || role === 'UNKNOWN' ? 'sm:col-span-2 space-y-1' : 'space-y-1'}>
        <h3 className="text-[11px] text-slate-700">{label}</h3>
        <ThumbGroup projectId={projectId} label={label} files={files} />
      </section>
    })}
  </>
}
export default PackageThumbs
