import { warrantyStatus } from './warrantyStatus'
import React, { useEffect, useRef, useState } from 'react'
import { LegalHoldProject } from '../../../types/domain'
import { describeRetentionReason } from './retentionReasonLabels'
import { retentionService } from '../../../api/services/retentionService'
import { RetentionBasisForm, type ReviewedRetentionFile } from './RetentionBasisForm'

interface RetentionFileDetail {
  info: string
  reasons?: string[]
  data?: ReviewedRetentionFile
}

export interface ProjectRetentionDetailModalProps {
  project: LegalHoldProject | null
  isOpen: boolean
  onClose: () => void
  onOpenCreateDeletionForProject?: (projectId: string) => void
}

export const ProjectRetentionDetailModal: React.FC<ProjectRetentionDetailModalProps> = ({
  project,
  isOpen,
  onClose,
  onOpenCreateDeletionForProject
}) => {
  const [evalItems, setEvalItems] = useState<Array<{ fileId: string; eligibility: string; reasonCodes: string[] }>>([])
  const [evalMeta, setEvalMeta] = useState<{ status: string; evaluatedAt: string; policyVersion: string } | null>(null)
  const [evalError, setEvalError] = useState<string | null>(null)
  const [evalLoading, setEvalLoading] = useState(false)
  const [files, setFiles] = useState<Record<string, RetentionFileDetail>>({})
  const fileReads = useRef<{ controller: AbortController; pending: Set<string> } | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const [evalBusy, setEvalBusy] = useState(false)

  const beErr = (err: unknown): string => {
    const e = err as { response?: { status?: number; data?: { detail?: string; title?: string; code?: string } }; message?: string }
    const d = e?.response?.data?.detail || e?.response?.data?.title || e?.response?.data?.code || e?.message || 'Lỗi không xác định'
    return e?.response?.status ? `HTTP ${e.response.status}: ${d}` : d
  }

  useEffect(() => {
    if (!isOpen || !project) return
    const controller = new AbortController()
    fileReads.current = { controller, pending: new Set() }
    setEvalItems([]); setEvalMeta(null); setEvalError(null); setFiles({}); setEvalLoading(true)
    ;(async () => {
      try {
        const list = await retentionService.getRetentionEvaluations(project.project_id, controller.signal)
        controller.signal.throwIfAborted()
        const latest = [...list].sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)))[0]
        if (!latest) return
        const detail = await retentionService.getRetentionEvaluationDetail(project.project_id, latest.id, controller.signal)
        if (controller.signal.aborted) return
        setEvalMeta({ status: detail.status, evaluatedAt: detail.evaluatedAt, policyVersion: detail.policyVersion })
        setEvalItems(detail.items || [])
      } catch (err) {
        if (!controller.signal.aborted) setEvalError(beErr(err))
      } finally {
        if (!controller.signal.aborted) setEvalLoading(false)
      }
    })()
    return () => controller.abort()
  }, [isOpen, project?.project_id, reloadTick])

  // POST /projects/{p}/retention/evaluations (202) → poll GET evaluations/{id} đến khi BE hoàn tất → đọc lại kết quả.
  const runEvaluation = async () => {
    if (!project || evalBusy) return
    setEvalBusy(true); setEvalError(null)
    try {
      const created = await retentionService.createRetentionEvaluation(project.project_id, {})
      if (!created?.id) throw new Error('BE không trả mã đánh giá để đối chiếu.')
      let status = created.status
      for (let i = 0; i < 30 && status !== 'COMPLETE' && status !== 'FAILED'; i++) {
        await new Promise((r) => setTimeout(r, 2000))
        status = (await retentionService.getRetentionEvaluationDetail(project.project_id, created.id)).status
      }
      if (status === 'FAILED') throw new Error('BE báo đánh giá lưu trữ thất bại.')
      if (status !== 'COMPLETE') throw new Error('Đánh giá chưa hoàn tất sau 60 giây; mở lại để xem kết quả.')
      setReloadTick((t) => t + 1)
    } catch (err) {
      setEvalError(beErr(err))
    } finally {
      setEvalBusy(false)
    }
  }

  const showFile = async (fileId: string) => {
    const read = fileReads.current
    if (!project || !read || read.pending.has(fileId)) return
    const { signal } = read.controller
    read.pending.add(fileId)
    try {
      const f = await retentionService.getRetentionFile(project.project_id, fileId, signal)
      if (signal.aborted) return
      if (f.fileId !== fileId) throw new Error('Máy chủ trả hồ sơ của tệp khác.')
      const applicableObligations = f.applicableObligations || []
      setFiles((prev) => ({
        ...prev,
        [fileId]: {
          info: `Phân loại: ${f.classification} • Kiểm kê ${f.inventoryComplete ? 'đầy đủ' : 'chưa đầy đủ'} • Nghĩa vụ bảo hành: ${applicableObligations.length} • Lệnh phong tỏa đang hiệu lực: ${f.activeHoldCount}`,
          reasons: Array.isArray(f.inventoryReasonCodes) ? f.inventoryReasonCodes : [],
          data: { applicableObligations, basisSnapshot: f.basisSnapshot },
        },
      }))
    } catch (err) {
      if (!signal.aborted) setFiles((prev) => ({ ...prev, [fileId]: { info: 'Không đọc được: ' + beErr(err) } }))
    } finally {
      read.pending.delete(fileId)
    }
  }

  if (!isOpen || !project) return null

  const isEligible = project.is_warranty_expired && project.years_since_warranty_end >= 5 && !project.is_legal_hold

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="retention-detail-title"
    >
      <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-brand-border bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-brand-border bg-[#FFFBF7] p-4">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-brand-gold">
              folder_managed
            </span>
            <div>
              <h3 id="retention-detail-title" className="font-bold text-slate-900 text-sm">
                Chi Tiết Hồ Sơ &amp; Tình Trạng Lưu Trữ
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">
                {project.project_name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
            title="Đóng"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto">
        <div className="grid items-start gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="min-w-0 space-y-4">
          {project.is_legal_hold ? (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 space-y-1.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-rose-800">
                <span className="material-symbols-outlined text-[18px] text-rose-600">
                  gavel
                </span>
                <span>ĐANG CÓ LỆNH PHONG TỎA PHÁP LÝ</span>
              </div>
              <p className="text-[11px] text-rose-700">Các lệnh dưới đây đang bảo vệ hồ sơ khỏi việc giải phóng dữ liệu.</p>
              {(project.active_holds ?? []).map(hold => <div key={hold.id} className="border-t border-rose-200 pt-2 text-[11px]">
                <p className="break-words">{hold.reason}</p>
                <time dateTime={hold.createdAt}>{new Date(hold.createdAt).toLocaleString('vi-VN')}</time>
              </div>)}
            </div>
          ) : isEligible ? (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center gap-2 text-xs">
              <span className="material-symbols-outlined text-[18px] text-emerald-600">
                check_circle
              </span>
              <div>
                <span className="font-bold block">CẦN ĐÁNH GIÁ ĐIỀU KIỆN LƯU TRỮ</span>
                <span className="text-[11px] text-emerald-700">
                  Bảo hành đã kết thúc trên 5 năm. Cần đánh giá căn cứ lưu trữ và phong tỏa theo từng tệp.
                </span>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center gap-2 text-xs">
              <span className="material-symbols-outlined text-[18px] text-slate-500">
                schedule
              </span>
              <div>
                <span className="font-bold block">ĐANG TRONG THỜI HẠN LƯU TRỮ PHÁP LÝ</span>
                <span className="text-[11px] text-slate-600">
                  {warrantyStatus(project.warranty_end_iso)}
                </span>
              </div>
            </div>
          )}

        <div className="space-y-3 text-xs">
          <dl className="grid grid-cols-2 gap-3 rounded-lg border border-brand-border bg-[#FFFBF7] p-3">
            <div><dt className="text-[#645B55]">Thời hạn bảo hành</dt><dd className="font-semibold">{project.warranty_end_date}</dd></div>
            <div><dt className="text-[#645B55]">Tình trạng bảo hành</dt><dd className="font-semibold">{warrantyStatus(project.warranty_end_iso)}</dd></div>
          </dl>
          <div className="space-y-1 rounded-lg border border-brand-border bg-[#FFFBF7] p-3 text-[11px] text-[#645B55]">
            <p className="font-semibold text-[#241D19]">Thời hạn lưu trữ hồ sơ công trình</p>
            <p>Theo quy định quản lý chất lượng công trình giao thông và quy tắc <strong>BR-45</strong>, toàn bộ ảnh khảo sát Drone, video hành trình tuần đường, hồ sơ đo đạc và biên bản nghiệm thu phải được lưu trữ tối thiểu <strong>hết hạn bảo hành + 5 năm</strong>.</p>
          </div>
        </div>
        </div>
        <section aria-label="Kết quả đánh giá lưu trữ" className="min-w-0 text-xs">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <h4 className="font-bold text-slate-800">Kết quả đánh giá lưu trữ từ hệ thống</h4>
            <button type="button" disabled={evalBusy || evalLoading} onClick={() => { void runEvaluation() }} className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer">{evalBusy ? 'Đang đánh giá…' : 'Chạy đánh giá mới'}</button>
          </div>
          {evalLoading && <p className="text-slate-500">Đang tải...</p>}
          {evalError && (
            <p className="p-2 text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">Không tải được đánh giá lưu trữ: {evalError}</p>
          )}
          {!evalLoading && !evalError && !evalMeta && <p className="text-slate-500">Chưa có đánh giá lưu trữ nào trong CSDL.</p>}
          {evalMeta && (
            <div className="space-y-1.5">
              <p className="text-[11px] text-slate-500">
                Trạng thái: <strong>{evalMeta.status}</strong> • Chính sách {evalMeta.policyVersion} • Đánh giá lúc {new Date(evalMeta.evaluatedAt).toLocaleString('vi-VN')}
              </p>
              {evalItems.map((it) => {
                const file = files[it.fileId]
                return (
                <div key={it.fileId} className="p-2 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate-700">Tệp {it.fileId.slice(0, 8).toUpperCase()}</span>
                    <button type="button" onClick={() => showFile(it.fileId)} className="text-[11px] text-blue-700 hover:underline cursor-pointer">Xem chi tiết tệp</button>
                  </div>
                  <div className="text-[11px] text-slate-700 mt-0.5">Điều kiện: <strong>{it.eligibility}</strong></div>
                  {it.reasonCodes?.length > 0 && <div className="text-[11px] text-slate-500 mt-0.5">Lý do: {it.reasonCodes.join(', ')}</div>}
                  {file && <div className="text-[11px] text-slate-600 mt-1 pt-1 border-t border-slate-200">{file.info}</div>}
                  {!!file?.reasons?.length && (
                    <ul className="mt-1 space-y-0.5 text-[11px] text-amber-800" aria-label="Lý do kiểm kê chưa đầy đủ">
                      {file.reasons.map((code) => { const d = describeRetentionReason(code); return (
                        <li key={code}><span className="font-mono">{code}</span>{d.text ? ' — ' + d.text + ' · Xử lý: ' + d.owner : ''}</li>
                      ) })}
                    </ul>
                  )}
                  {file?.data && <RetentionBasisForm key={project.project_id}
                    projectId={project.project_id} fileId={it.fileId} initialFile={file.data} />}
                </div>
                )
              })}
            </div>
          )}
        </section>
        </div>
        </div>

        {/* Footer actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-brand-border bg-[#FFFBF7] p-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            Đóng
          </button>

          {isEligible && onOpenCreateDeletionForProject && (
            <button
              type="button"
              onClick={() => {
                onOpenCreateDeletionForProject(project.project_id)
                onClose()
              }}
              className="px-4 py-2 rounded-lg bg-brand-gold hover:bg-brand-goldDark text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">delete_sweep</span>
              <span>Lập đề xuất hủy hồ sơ này</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
