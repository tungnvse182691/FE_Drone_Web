import { useEffect, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import type { Pm12Session } from '../../../api/pm12'
import { verificationCaseService, type VerificationPoint } from '../../../api/services/verificationCaseService'
import { PmEvidenceGallery, type PmEvidencePhoto } from '../../../components/ui/PmDetailControls'
import { Button } from '../../../components/ui/Button'

type Props = { session: Pm12Session; projectId: string; reportId: string; point: VerificationPoint }

export function PointEvidence(props: Props) {
  const [show, setShow] = useState(false)
  const count = props.point.evidenceRefs.length
  return <section>
    <h4>Ảnh xác minh</h4>
    {!count ? <p className="case-workspace-meta">Chưa có ảnh xác minh cho điểm này.</p> : <>
      {show && <PointGallery {...props} />}
      <Button size="sm" variant="outline" aria-expanded={show} onClick={() => setShow(!show)}>
        {show ? 'Ẩn ảnh' : `Xem ${count} ảnh`}
      </Button>
    </>}
  </section>
}

function PointGallery({ session, projectId, reportId, point }: Props) {
  const refs = point.evidenceRefs
  const { blobs, loading, failed, retry } = useQueries({
    queries: refs.map(({ evidenceId, sourceId, fileId }) => ({
      queryKey: ['case-operations', session, 'photo', projectId, reportId, point.pointId, evidenceId, sourceId, fileId],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        verificationCaseService.preview(session, { projectId, sourceId }, fileId, signal),
      gcTime: 0, staleTime: 0, retry: false,
    })),
    combine: results => ({
      blobs: results.map(result => result.isSuccess && !result.isFetching ? result.data : undefined),
      loading: results.some(result => result.isFetching),
      failed: results.some(result => result.isError),
      retry: () => results.forEach(result => { if (result.isError) void result.refetch() }),
    }),
  })
  const [gallery, setGallery] = useState<{ blobs: typeof blobs; photos: PmEvidencePhoto[] }>()
  useEffect(() => {
    const photos = blobs.flatMap((blob, i) => blob ? [{
      id: refs[i].evidenceId, src: URL.createObjectURL(blob), label: `Ảnh xác minh ${i + 1}`,
    }] : [])
    setGallery({ blobs, photos })
    return () => photos.forEach(photo => URL.revokeObjectURL(photo.src))
  }, [blobs, refs])

  return <>
    {loading && <p role="status">Đang tải ảnh…</p>}
    {failed && <div role="alert">Không tải được một số ảnh.
      <Button size="sm" variant="ghost" onClick={retry}>Tải lại ảnh</Button>
    </div>}
    {gallery?.blobs === blobs && gallery.photos.length > 0 &&
      <PmEvidenceGallery label="Ảnh xác minh tại điểm" photos={gallery.photos} />}
  </>
}
