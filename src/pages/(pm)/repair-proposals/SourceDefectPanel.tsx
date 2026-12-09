import React, { useCallback, useEffect, useRef, useState } from 'react'
import { FileSearch, ImageOff, Images } from 'lucide-react'
import { apiClient } from '../../../api/client'
import { exportError } from '../../../api/services/projectExportService'
import { Empty, Feedback, KV, Loading, PanelButton, PanelShell, Pill, SectionTitle } from '../../../components/ui/PanelKit'
import type { RepairItem } from '../../../api/services/repairWorkflowService'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import { DEFECT_TYPE_LABELS } from '../../../api/services/surveyService'
import { defectSeverity, defectStatus, fastTrackTypeName } from '../fast-track/defectPresentation'

interface SourceDefect {
  defectId: string; defectTypeCode?: string | null; severity?: string | null; status?: string | null; geometryWkt?: string | null; srid?: number | null
  dataKind?: string | null; version?: string | null; missingSections?: string[] | null
  evidence?: Array<{ evidenceId: string; contentPath?: string | null; sourceKind?: string | null; capturedAt?: string | null }> | null
}
const MISSING_SECTION_LABELS: Record<string, string> = {
  AI_SOURCE_UNAVAILABLE: 'Chưa có thông tin về phát hiện AI gốc.',
  SOURCE_EVIDENCE_UNAVAILABLE: 'Chưa có minh chứng từ hồ sơ nguồn.',
}

/** Khiếm khuyết gốc của hạng mục: GET …/items/{itemId}/source-defect (PM/Sup). Ảnh bằng chứng mở theo contentPath do BE trả (kiểm quyền mỗi lần). */
export const SourceDefectPanel: React.FC<{ projectId: string; packageId: string; items: RepairItem[] }> = ({ projectId, packageId, items }) => {
  const { names: typeNames } = useDefectTypeNames()
  const [itemId, setItemId] = useState(items[0]?.id || '')
  useEffect(() => { if (!items.some((i) => i.id === itemId)) setItemId(items[0]?.id || '') }, [items, itemId])
  const [data, setData] = useState<SourceDefect | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [errorDetails, setErrorDetails] = useState('')
  const [images, setImages] = useState<Record<string, string>>({})
  const imagesRef = useRef<Record<string, string>>({})
  const itemSeq = useRef(0)
  const request = useRef<AbortController | null>(null)
  const mountedRef = useRef(true)
  const [imgError, setImgError] = useState('')

  const revokeAllImages = useCallback(() => {
    Object.values(imagesRef.current).forEach((u) => URL.revokeObjectURL(u))
    imagesRef.current = {}
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      itemSeq.current++
      request.current?.abort()
      revokeAllImages()
    }
  }, [revokeAllImages])

  useEffect(() => {
    itemSeq.current++
    request.current?.abort()
    revokeAllImages()
    setData(null)
    setLoading(false)
    setError('')
    setErrorDetails('')
    setImages({})
    setImgError('')
  }, [itemId, projectId, packageId, revokeAllImages])

  const load = async () => {
    if (!itemId) return
    const item = items.find(row => row.id === itemId)
    if (!item) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const my = ++itemSeq.current
    setLoading(true); setError(''); setErrorDetails(''); setData(null); setImgError('')
    revokeAllImages(); setImages({})
    try {
      const { data: d } = await apiClient.get<SourceDefect>(`/projects/${projectId}/repair-packages/${packageId}/items/${itemId}/source-defect`, { signal: controller.signal })
      if (d?.defectId !== item.defectId) throw new Error('Khiếm khuyết gốc không khớp hạng mục đang xem.')
      if (mountedRef.current && itemSeq.current === my) setData(d)
    } catch (e) {
      if (mountedRef.current && itemSeq.current === my) {
        const details = exportError(e)
        setErrorDetails(details)
        setError(/^HTTP 403\b/.test(details) ? 'Bạn không có quyền xem khiếm khuyết gốc của hạng mục này.'
          : /^HTTP 404\b/.test(details) ? 'Không tìm thấy hồ sơ nguồn của hạng mục này.'
            : 'Không tải được hồ sơ nguồn. Vui lòng thử lại.')
      }
    } finally {
      if (mountedRef.current && itemSeq.current === my) setLoading(false)
    }
  }
  const openImage = async (ev: NonNullable<SourceDefect['evidence']>[number]) => {
    const my = itemSeq.current
    setImgError('')
    try {
      if (!ev.contentPath || !/^\/(?:api\/v1\/)?(?:projects|cases)\/[\w/-]+$/.test(ev.contentPath)) throw new Error('Máy chủ chưa cung cấp đường dẫn ảnh hợp lệ.')
      const path = ev.contentPath.startsWith('/api/v1') ? ev.contentPath.slice('/api/v1'.length) : ev.contentPath
      const r = await apiClient.get<Blob>(path, { responseType: 'blob', signal: request.current?.signal })
      if (!r.data.type.startsWith('image/')) throw new Error('Máy chủ không trả nội dung ảnh.')
      const nextUrl = URL.createObjectURL(r.data)
      if (!mountedRef.current || itemSeq.current !== my) {
        URL.revokeObjectURL(nextUrl)
        return
      }
      const prev = imagesRef.current[ev.evidenceId]
      if (prev && prev !== nextUrl) URL.revokeObjectURL(prev)
      imagesRef.current = { ...imagesRef.current, [ev.evidenceId]: nextUrl }
      setImages({ ...imagesRef.current })
    } catch (e) {
      if (mountedRef.current && itemSeq.current === my) {
        setImgError(`Không mở được ảnh (quyền được kiểm lại mỗi lần): ${exportError(e)}`)
      }
    }
  }

  if (!items.length) return null
  return (
    <PanelShell icon={<FileSearch size={18} aria-hidden="true" />} title="Khiếm khuyết gốc của hạng mục" data-testid="source-defect-panel">
      <div className="flex flex-wrap items-end gap-2">
        {items.length > 1 && <select aria-label="Chọn hạng mục" className="rg-field !w-auto" value={itemId} onChange={(e) => { request.current?.abort(); ++itemSeq.current; setItemId(e.target.value); setData(null); setLoading(false); setError('') }}>
          {items.map((i, index) => <option key={i.id} value={i.id}>Hạng mục {index + 1}</option>)}
        </select>}
        <PanelButton variant="primary" loading={loading} disabled={loading || !itemId} onClick={() => { void load() }}>Xem khiếm khuyết gốc</PanelButton>
      </div>
      <Feedback error={error || imgError} />
      {errorDetails && <details className="text-xs break-words">
        <summary className="cursor-pointer">Thông tin lỗi để đối soát</summary>
        <p>{errorDetails}</p>
      </details>}
      {loading && <Loading>Đang đọc khiếm khuyết gốc…</Loading>}
      {data && (
        <div className="space-y-3">
          <KV items={[
            { k: 'Loại hư hỏng', v: DEFECT_TYPE_LABELS[data.defectTypeCode?.toUpperCase() || ''] || fastTrackTypeName(data.defectTypeCode, typeNames) },
            { k: 'Mức độ', v: defectSeverity(data.severity ?? undefined) },
            { k: 'Trạng thái', v: defectStatus(data.status) },
            { k: 'Nguồn dữ liệu', v: data.dataKind === 'CURRENT_SOURCE' ? 'Khiếm khuyết hiện tại' : 'Chưa xác định' },
            { k: 'Vị trí', v: data.geometryWkt ? 'Có dữ liệu hình học' : 'Chưa có hình học' },
          ]} />
          {data.dataKind === 'CURRENT_SOURCE' && <p className="text-xs text-[var(--rg-text-muted)]">Thông tin có thể khác dữ liệu đã lưu khi lập phương án.</p>}
          {!!data.missingSections?.length && (
            <ul className="text-xs text-[var(--rg-text-secondary)]">
              {[...new Set(data.missingSections.map(code => MISSING_SECTION_LABELS[code] || 'Một phần hồ sơ nguồn chưa được cung cấp.'))].map(label => <li key={label}>{label}</li>)}
            </ul>
          )}
          <details className="text-xs break-words">
            <summary className="cursor-pointer">Thông tin đối soát</summary>
            <KV items={[
              { k: 'Mã khiếm khuyết', v: data.defectId, mono: true },
              ...[data.defectTypeCode, data.severity, data.status, data.dataKind, ...(data.missingSections || [])]
                .filter(Boolean).map((code, index) => ({ k: 'Mã nguồn ' + (index + 1), v: code, mono: true })),
              ...(data.geometryWkt ? [{ k: 'Hình học', v: `${data.geometryWkt}${data.srid ? ` (SRID ${data.srid})` : ''}`, mono: true }] : []),
            ]} />
          </details>
          <SectionTitle icon={<Images size={16} className="text-[var(--accent-ink)]" aria-hidden="true" />}>Ảnh/bằng chứng gốc</SectionTitle>
          {!data.evidence?.length ? <Empty icon={<ImageOff size={18} className="text-[var(--accent-ink)] shrink-0" aria-hidden="true" />}>Không có ảnh bằng chứng được phép đọc cho khiếm khuyết này.</Empty> : (
            <ul className="space-y-2">
              {data.evidence.map((ev) => (
                <li key={ev.evidenceId} className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-2 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono">{ev.evidenceId.slice(0, 8)}</span><Pill tone="neutral">{ev.sourceKind || 'Nguồn chưa rõ'}</Pill>
                    <span className="text-slate-500">{ev.capturedAt ? new Date(ev.capturedAt).toLocaleString('vi-VN') : 'Chưa có thời điểm chụp'}</span>
                    {!images[ev.evidenceId] && <PanelButton onClick={() => { void openImage(ev) }}>Mở ảnh</PanelButton>}
                  </div>
                  {images[ev.evidenceId] && <img alt={`Bằng chứng ${ev.evidenceId.slice(0, 8)}`} onError={() => {
                    URL.revokeObjectURL(imagesRef.current[ev.evidenceId])
                    const remaining = { ...imagesRef.current }
                    delete remaining[ev.evidenceId]
                    imagesRef.current = remaining
                    setImages(remaining)
                    setImgError('Không hiển thị được ảnh. Chọn Mở ảnh để thử lại.')
                  }} src={images[ev.evidenceId]} className="max-h-72 rounded-lg border border-brand-border" />}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </PanelShell>
  )
}
