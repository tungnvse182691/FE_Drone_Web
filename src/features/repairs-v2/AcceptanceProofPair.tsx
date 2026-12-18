import { useState } from 'react'
import { AppDialog } from '../../components/ui/OverlayKit'
import { FieldRepairProjection, groupSubmissionPhotos } from '../../pages/(pm)/field-tasks/FieldSubmissionBlock'
import { EvidencePhoto } from '../../pages/(sup)/evidence-closeout/EvidencePhoto'
import { NO_DATA } from '../../pages/(sup)/evidence-closeout/acceptanceLabels'
import type { CaseItem, PhotoRef } from '../../pages/(sup)/evidence-closeout/types'

function ProofPhoto({ project, photo, label }: { project?: string; photo: PhotoRef; label: string }) {
  const [loaded, setLoaded] = useState(false)
  const [open, setOpen] = useState(false)
  return <figure className="repairs-evidence">
    <div className="repair-proof-image">
      <EvidencePhoto projectId={project} photo={photo} alt={label} zoomable={false} fit="contain"
        onRef={state => setLoaded(state === 'ok')} />
      {loaded && <button className="repair-proof-zoom" type="button" aria-label={'Phóng to ' + label}
        onClick={() => setOpen(true)} />}
    </div>
    {open && <AppDialog open title={label} size="lg" onOpenChange={setOpen}>
      <div className="repair-lightbox">
        <EvidencePhoto projectId={project} photo={photo} alt={label} zoomable={false} fit="contain" />
      </div>
    </AppDialog>}
  </figure>
}

export function AcceptanceProofPair({ item }: { item: CaseItem }) {
  const refs = [item.before_ref, item.after_ref, ...(item.other_refs ?? [])]
    .filter((photo): photo is PhotoRef => photo?.source === 'SUBMISSION')
  const groups = groupSubmissionPhotos(refs)
  const before = groups.find(group => group.role === 'BEFORE')?.files ?? []
  const after = groups.find(group => group.role === 'AFTER')?.files ?? []
  const other = groups.filter(group => group.role !== 'BEFORE' && group.role !== 'AFTER')

  function renderPhotos(label: string, photos: PhotoRef[]) {
    return <section aria-label={label} className="repair-stack">
      <h3>{label}</h3>
      {photos.map((photo, index) => <ProofPhoto key={photo.fileId} photo={photo} project={item.project_id} label={label + ' · Ảnh ' + (index + 1)} />)}
      {!photos.length && <p className="repair-muted">
        {label === 'Sau sửa' && item.after_photo_required ? 'Bản nộp thiếu ảnh sau sửa chữa.' : 'Chưa có ảnh.'}
      </p>}
    </section>
  }

  return <section className="repair-package repair-panel repair-pad repair-stack">
    <h2>Đối chiếu ảnh trước và sau sửa chữa</h2>
    {!refs.length && item.load_notes?.some(note => note.startsWith('Không đọc được bản nộp') || note.startsWith('Không đọc được nhiệm vụ')) &&
      <p role="alert">Không đọc được hồ sơ ảnh. Xem chi tiết lỗi tải bản nộp bên dưới.</p>}
    {item.submission_id && item.chainage !== NO_DATA && <p>Lý trình quan sát · {item.chainage}</p>}
    {item.submission_id && item.current_repair && <FieldRepairProjection
      submission={{ id: item.submission_id, currentRepair: item.current_repair }} showMissingDecisions={false} />}
    <div className="proof-pair">
      {renderPhotos('Trước sửa', before)}
      {renderPhotos('Sau sửa', after)}
    </div>
    {other.map(group => <div key={group.role}>{renderPhotos(group.label, group.files)}</div>)}
  </section>
}
