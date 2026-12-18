import { businessLabel } from '../../../lib/businessLabel'
import { warrantyStatus } from './warrantyStatus'
import React, { useEffect, useRef, useState } from 'react'
import { ControlDialog } from './ControlDialog'
import { Button as ArcButton } from '@/components/arc/button/button'
import { LegalHoldProject } from '../../../types/domain'
import { describeRetentionReason } from './retentionReasonLabels'
import { retentionService } from '../../../api/services/retentionService'
import { RetentionBasisForm } from './RetentionBasisForm'

export interface ProjectRetentionDetailModalProps {
  project: LegalHoldProject | null
  isOpen: boolean
  evaluationId?: string
  onEvaluationCreated?: () => void
  onClose: () => void
  onOpenCreateDeletionForProject?: (projectId: string) => void
}

export const ProjectRetentionDetailModal: React.FC<ProjectRetentionDetailModalProps> = ({
  project,
  isOpen,
  evaluationId,
  onEvaluationCreated,
  onClose,
  onOpenCreateDeletionForProject
}) => {
  const [evalItems, setEvalItems] = useState<Array<{ fileId: string; eligibility: string; reasonCodes: string[] }>>([])
  const [evalMeta, setEvalMeta] = useState<{ status: string; evaluatedAt: string; policyVersion: string } | null>(null)
  const [evalError, setEvalError] = useState<string | null>(null)
  const [evalLoading, setEvalLoading] = useState(false)
  const [fileInfo, setFileInfo] = useState<Record<string, string>>({})
  const [fileDetails, setFileDetails] = useState<Record<string, any>>({})
  const [fileReasons, setFileReasons] = useState<Record<string, string[]>>({})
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
    setEvalItems([]); setEvalMeta(null); setEvalError(null); setFileInfo({}); setFileDetails({}); setFileReasons({}); setEvalLoading(true)
    ;(async () => {
      try {
        let id = evaluationId
        if (!id) {
          const list = await retentionService.getRetentionEvaluations(project.project_id, controller.signal, { sort: 'newest', limit: 1 })
          controller.signal.throwIfAborted()
          id = list[0]?.id
        }
        if (!id) return
        const detail = await retentionService.getRetentionEvaluationDetail(project.project_id, id, controller.signal)
        if (detail.id !== id) throw new Error('Máy chủ trả về đợt đánh giá khác với hồ sơ đã chọn.')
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
  }, [isOpen, project?.project_id, evaluationId, reloadTick])

  // POST /projects/{p}/retention/evaluations (202) → poll GET evaluations/{id} đến khi BE hoàn tất → đọc lại kết quả.
  const runEvaluation = async () => {
    const signal = fileReads.current?.controller.signal
    if (!project || evalBusy || !signal || signal.aborted) return
    setEvalBusy(true); setEvalError(null)
    try {
      const created = await retentionService.createRetentionEvaluation(project.project_id, {})
      if (!created?.id) throw new Error('BE không trả mã đánh giá để đối chiếu.')
      if (signal.aborted) return
      onEvaluationCreated?.()
      let result = created
      let status = result.status
      for (let i = 0; i < 30 && status !== 'COMPLETE' && status !== 'FAILED'; i++) {
        await new Promise((r) => setTimeout(r, 2000))
        if (signal.aborted) return
        result = await retentionService.getRetentionEvaluationDetail(project.project_id, created.id, signal)
        if (result.id !== created.id) throw new Error('Máy chủ trả về đợt đánh giá khác với yêu cầu.')
        status = result.status
      }
      if (status === 'FAILED') throw new Error('BE báo đánh giá lưu trữ thất bại.')
      if (status !== 'COMPLETE') throw new Error('Đánh giá chưa hoàn tất sau 60 giây; mở lại để xem kết quả.')
      if (signal.aborted) return
      setEvalMeta({ status, evaluatedAt: result.evaluatedAt, policyVersion: result.policyVersion })
      setEvalItems(result.items ?? [])
      onEvaluationCreated?.()
    } catch (err) {
      if (!signal.aborted) setEvalError(beErr(err))
    } finally {
      setEvalBusy(false)
    }
  }

  const showFile = async (fileId: string) => {
    if (!project) return
    const scope = fileReads.current
    if (!scope || scope.controller.signal.aborted || scope.pending.has(fileId)) return
    scope.pending.add(fileId)
    try {
      const f = await retentionService.getRetentionFile(project.project_id, fileId, scope.controller.signal)
      if (scope.controller.signal.aborted) return
      if (f.fileId && f.fileId !== fileId) throw new Error('BE trả thông tin lưu trữ không khớp mã tệp đã chọn.')
      setFileDetails((prev) => ({ ...prev, [fileId]: f }))
      setFileReasons((prev) => ({ ...prev, [fileId]: Array.isArray(f.inventoryReasonCodes) ? f.inventoryReasonCodes : [] }))
      setFileInfo((prev) => ({
        ...prev,
        [fileId]: `Phân loại: ${f.classification} • Kiểm kê ${f.inventoryComplete ? 'đầy đủ' : 'chưa đầy đủ'} • Nghĩa vụ bảo hành: ${(f.applicableObligations || []).length} • Lệnh phong tỏa đang hiệu lực: ${f.activeHoldCount}`,
      }))
    } catch (err) {
      if (!scope.controller.signal.aborted) {
        setFileInfo((prev) => ({ ...prev, [fileId]: 'Không đọc được: ' + beErr(err) }))
      }
    } finally {
      scope.pending.delete(fileId)
    }
  }

  const isEligible = !!project && project.is_warranty_expired && project.years_since_warranty_end >= 5 && !project.is_legal_hold

  return (
    <ControlDialog
      open={isOpen && !!project}
      onClose={onClose}
      title="Chi tiết hồ sơ lưu trữ"
      description={project?.project_name}
      wide
      busy={evalBusy}
    >
      {project && (
      <div className="panel flex flex-col overflow-hidden">
        <div className="min-h-0">
        <div className="grid items-start gap-4 p-6 grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="min-w-0 space-y-4">
          {project.is_legal_hold ? (
            <div className="p-3 rounded-lg bg-[var(--soft)] border border-[var(--line)] text-[var(--bad)] space-y-1.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-[var(--bad)]">
                <span className="material-symbols-outlined text-[18px] text-[var(--bad)]">
                  gavel
                </span>
                <span>ĐANG CÓ LỆNH PHONG TỎA PHÁP LÝ</span>
              </div>
              <p className="text-[11px] text-[var(--bad)]">Các lệnh dưới đây đang bảo vệ hồ sơ khỏi việc giải phóng dữ liệu.</p>
              {(project.active_holds ?? []).map(hold => <div key={hold.id} className="border-t border-[var(--line)] pt-2 text-[11px]">
                <p className="break-words">{hold.reason}</p>
                <time dateTime={hold.createdAt}>{new Date(hold.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</time>
              </div>)}
            </div>
          ) : isEligible ? (
            <div className="p-3 rounded-lg bg-[var(--soft)] border border-[var(--line)] text-[var(--good)] flex items-center gap-2 text-xs">
              <span className="material-symbols-outlined text-[18px] text-[var(--good)]">
                check_circle
              </span>
              <div>
                <span className="font-bold block">CẦN ĐÁNH GIÁ ĐIỀU KIỆN LƯU TRỮ</span>
                <span className="text-[11px] text-[var(--good)]">
                  Bảo hành đã kết thúc trên 5 năm. Cần đánh giá căn cứ lưu trữ và phong tỏa theo từng tệp.
                </span>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-[var(--soft)] border border-[var(--line)] text-[var(--ink)] flex items-center gap-2 text-xs">
              <span className="material-symbols-outlined text-[18px] text-[var(--muted)]">
                schedule
              </span>
              <div>
                <span className="font-bold block">ĐANG TRONG THỜI HẠN LƯU TRỮ PHÁP LÝ</span>
                <span className="text-[11px] text-[var(--muted)]">
                  {warrantyStatus(project.warranty_end_iso)}
                </span>
              </div>
            </div>
          )}

        <div className="space-y-3 text-xs">
          <dl className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--line)] bg-[var(--soft)] p-3">
            <div><dt className="text-[var(--muted)]">Thời hạn bảo hành</dt><dd className="font-semibold text-[var(--ink)]">{project.warranty_end_date}</dd></div>
            <div><dt className="text-[var(--muted)]">Tình trạng bảo hành</dt><dd className="font-semibold text-[var(--ink)]">{warrantyStatus(project.warranty_end_iso)}</dd></div>
          </dl>
          <div className="space-y-1 rounded-lg border border-[var(--line)] bg-[var(--soft)] p-3 text-[11px] text-[var(--muted)]">
            <p className="font-semibold text-[var(--ink)]">Thời hạn lưu trữ hồ sơ công trình</p>
            <p>Theo quy định quản lý chất lượng công trình giao thông và quy tắc <strong>BR-45</strong>, toàn bộ ảnh khảo sát Drone, video hành trình tuần đường, hồ sơ đo đạc và biên bản nghiệm thu phải được lưu trữ tối thiểu <strong>hết hạn bảo hành + 5 năm</strong>.</p>
          </div>
        </div>
        </div>
        <section aria-label="Kết quả đánh giá lưu trữ" className="min-w-0 text-xs">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <h4 className="font-bold text-[var(--ink)]">Kết quả đánh giá lưu trữ từ hệ thống</h4>
            {!evaluationId && <ArcButton type="button" size="sm" variant="secondary" loading={evalBusy}
              disabled={evalBusy || evalLoading} onClick={() => { void runEvaluation() }}>Yêu cầu đánh giá</ArcButton>}
          </div>
          {evalLoading && <p className="text-[var(--muted)]">Đang tải...</p>}
          {evalError && (
            <p className="p-2 text-[var(--bad)] bg-[var(--soft)] border border-[var(--line)] rounded-lg">Không tải được đánh giá lưu trữ: {evalError}</p>
          )}
          {!evalLoading && !evalError && !evalMeta && <p className="text-[var(--muted)]">Chưa có đánh giá lưu trữ nào trong CSDL.</p>}
          {evalMeta && (
            <div className="space-y-1.5">
              <p className="text-[11px] text-[var(--muted)]">
                Trạng thái: <strong>{evalMeta.status}</strong> • Chính sách {evalMeta.policyVersion}{evalMeta.evaluatedAt && ' · Đánh giá lúc ' + new Date(evalMeta.evaluatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
              </p>
              {evalItems.map((it) => (
                <div key={it.fileId} className="p-2 rounded-lg border border-[var(--line)] bg-[var(--soft)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="tabular-nums text-[11px] text-[var(--ink)]">Tệp {businessLabel(it.fileId, it, 'fileId')}</span>
                    <button type="button" onClick={() => showFile(it.fileId)} className="text-[11px] text-[var(--info)] hover:underline cursor-pointer">Xem chi tiết tệp</button>
                  </div>
                  <div className="text-[11px] text-[var(--ink)] mt-0.5">Điều kiện: <strong>{it.eligibility}</strong></div>
                  {it.reasonCodes?.length > 0 && <div className="text-[11px] text-[var(--muted)] mt-0.5">Lý do: {it.reasonCodes.join(', ')}</div>}
                  {fileInfo[it.fileId] && <div className="text-[11px] text-[var(--muted)] mt-1 pt-1 border-t border-[var(--line)]">{fileInfo[it.fileId]}</div>}
                  {fileInfo[it.fileId] && (fileReasons[it.fileId] || []).length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-[11px] text-[var(--warn)]" aria-label="Lý do kiểm kê chưa đầy đủ">
                      {(fileReasons[it.fileId] || []).map((code) => { const d = describeRetentionReason(code); return (
                        <li key={code}><span className="tabular-nums">{code}</span>{d.text ? ' — ' + d.text + ' · Xử lý: ' + d.owner : ''}</li>
                      ) })}
                    </ul>
                  )}
                  {fileInfo[it.fileId] && !fileInfo[it.fileId].startsWith('Không đọc được') && <RetentionBasisForm projectId={project.project_id} fileId={it.fileId} initialFile={fileDetails[it.fileId]} />}
                </div>
              ))}
            </div>
          )}
        </section>
        </div>
        </div>

        {/* Footer actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] p-4 px-6">
          <ArcButton type="button" variant="secondary" size="sm" disabled={evalBusy} onClick={onClose}>
            Đóng
          </ArcButton>

          {isEligible && onOpenCreateDeletionForProject && (
            <ArcButton
              type="button"
              size="sm"
              onClick={() => {
                onOpenCreateDeletionForProject(project.project_id)
                onClose()
              }}
              className="gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">delete_sweep</span>
              <span>Lập đề xuất hủy hồ sơ này</span>
            </ArcButton>
          )}
        </div>
      </div>
      )}
    </ControlDialog>
  )
}
