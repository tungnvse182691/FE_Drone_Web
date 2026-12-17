import type { OperationsPackage, Pm12Input } from '../../../api/pm12'
import { ResultPhotoGallery } from '../fast-track/CrewResultEvidence'
import { control } from './pmRepairControls'

type PackageSort = NonNullable<Pm12Input<'SearchOperationsPackages'>['sort']>
const sortLabels: Record<PackageSort, string> = {
  codeAsc: 'Mã gói tăng dần',
  codeDesc: 'Mã gói giảm dần',
  submittedAtDesc: 'Trình mới nhất',
  submittedAtAsc: 'Trình cũ nhất',
}

export function readPackageSort(value: string | null): PackageSort | undefined {
  return value && Object.prototype.hasOwnProperty.call(sortLabels, value) ? value as PackageSort : undefined
}

export function PackageSortSelect({ value, onChange }: { value?: PackageSort; onChange: (value: string) => void }) {
  return <label className="grid gap-1">Sắp xếp
    <select className={control} value={value ?? ''} onChange={event => onChange(event.target.value)}>
      <option value="">Mặc định</option>
      {Object.entries(sortLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  </label>
}

export function PackageListScope({ projectId, row }: { projectId: string; row: OperationsPackage }) {
  const { routeName, normalCount, fastTrackCount } = row
  const hasNormal = typeof normalCount === 'number' && normalCount > 0
  const hasFastTrack = typeof fastTrackCount === 'number' && fastTrackCount > 0
  const kind = hasNormal && hasFastTrack ? 'Hỗn hợp'
    : row.kind === 'FAST_TRACK_ONLY' ? 'Chỉ Fast Track'
    : row.kind === 'NORMAL' ? 'Có sửa thường'
    : undefined

  return <div className="flex flex-wrap items-center gap-2">
    {row.previewEvidence && <div className="pm-crew repair-row-preview">
      <ResultPhotoGallery projectId={projectId} groups={[{
        label: 'Ảnh hiện trường',
        photos: [{ photo: row.previewEvidence, label: 'Ảnh hiện trường · ' + (row.packageCode || 'Gói sửa chữa') }],
      }]} />
    </div>}
    <div className="min-w-0">
      {routeName && <div className="break-words">{routeName}</div>}
      {kind && <small className="repair-muted block">{kind}</small>}
      {(normalCount != null || fastTrackCount != null) && <small className="repair-muted block">
        {[normalCount != null && normalCount + ' sửa thường', fastTrackCount != null && fastTrackCount + ' sửa nhanh']
          .filter(Boolean).join(' · ')}
      </small>}
    </div>
  </div>
}
