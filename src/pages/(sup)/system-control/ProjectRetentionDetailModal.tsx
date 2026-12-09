import { warrantyStatus } from './warrantyStatus'
import React, { useEffect, useRef, useState } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { LegalHoldProject } from '../../../types/domain'
import {
  describeRetentionReason,
  retentionClassificationLabel,
  retentionEligibilityLabel,
  retentionEvalStatusLabel,
} from './retentionReasonLabels'
import { retentionService } from '../../../api/services/retentionService'
import { RetentionBasisForm } from './RetentionBasisForm'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'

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
  const isSupervisor = useAuthStore((s) => s.user?.role === RoleCode.SUPERVISOR)
  const [evalItems, setEvalItems] = useState<Array<{ fileId: string; eligibility: string; reasonCodes: string[] }>>([])
  const [evalMeta, setEvalMeta] = useState<{ status: string; evaluatedAt: string; policyVersion: string } | null>(null)
  const [evalError, setEvalError] = useState<string | null>(null)
  const [evalLoading, setEvalLoading] = useState(false)
  const [activeFileId, setActiveFileId] = useState<string | null>(null)
  const [fileInfo, setFileInfo] = useState<Record<string, string>>({})
  const [fileDetails, setFileDetails] = useState<Record<string, any>>({})
  const [fileReasons, setFileReasons] = useState<Record<string, string[]>>({})
  const fileReads = useRef<{ controller: AbortController; pending: Set<string> } | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const [evalBusy, setEvalBusy] = useState(false)

  const beErr = (err: unknown): string => {
    const e = err as { response?: { status?: number; data?: { detail?: string; title?: string; code?: string } }; message?: string }
    const status = e?.response?.status
    const code = e?.response?.data?.code
    if (status === 403 || code === 'access_forbidden') {
      return 'Tài khoản hiện tại không có quyền thực hiện thao tác quản trị lưu trữ này (chỉ Kỹ sư giám sát được phép).'
    }
    if (status === 412 || code === 'concurrency_conflict' || code === 'precondition_failed') {
      return 'Phiên bản dữ liệu lưu trữ đã thay đổi; vui lòng tải lại trước khi thực hiện.'
    }
    if (status === 409) {
      return 'Trạng thái hồ sơ hoặc kiểm kê hiện tại chưa cho phép thao tác này; vui lòng tải lại để kiểm tra.'
    }
    return e?.response?.data?.detail || e?.message || 'Không thể tải dữ liệu lưu trữ từ máy chủ.'
  }

  useEffect(() => {
    if (!isOpen || !project) return
    const controller = new AbortController()
    fileReads.current = { controller, pending: new Set() }
    setEvalItems([]); setEvalMeta(null); setEvalError(null); setActiveFileId(null); setFileInfo({}); setFileDetails({}); setFileReasons({}); setEvalLoading(true)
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
    if (!project) return
    if (activeFileId === fileId) {
      setActiveFileId(null)
      return
    }
    setActiveFileId(fileId)
    if (fileDetails[fileId]) return
    const scope = fileReads.current
    if (!scope || scope.controller.signal.aborted || scope.pending.has(fileId)) return
    scope.pending.add(fileId)
    try {
      const f = await retentionService.getRetentionFile(project.project_id, fileId, scope.controller.signal)
      if (scope.controller.signal.aborted) return
      if (f.fileId && f.fileId !== fileId) throw new Error('Máy chủ trả thông tin lưu trữ không khớp mã tệp đã chọn.')
      setFileDetails((prev) => ({ ...prev, [fileId]: f }))
      setFileReasons((prev) => ({ ...prev, [fileId]: Array.isArray(f.inventoryReasonCodes) ? f.inventoryReasonCodes : [] }))
      setFileInfo((prev) => ({
        ...prev,
        [fileId]: `Phân loại: ${retentionClassificationLabel(f.classification)} • Kiểm kê ${f.inventoryComplete ? 'đầy đủ' : 'chưa đầy đủ'} • Nghĩa vụ bảo hành: ${(f.applicableObligations || []).length} • Lệnh phong tỏa đang hiệu lực: ${f.activeHoldCount}`,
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
    <PageModalSlot
      isOpen={isOpen && !!project}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Lưu trữ & Pháp lý' },
        { label: project?.project_name || 'Chi tiết lưu trữ' }
      ]}
      title="Chi tiết hồ sơ & Tình trạng lưu trữ"
      subtitle={project?.project_name}
      backLabel="Quay lại lưu trữ & phong tỏa"
    >
      {project && (
      <div className="rg-holo-card flex flex-col overflow-hidden">
        <div className="min-h-0">
        <div className="grid items-start gap-4 p-5 sm:p-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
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
          <dl className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <div><dt className="text-[var(--text-muted)]">Thời hạn bảo hành</dt><dd className="font-semibold text-[var(--foreground)]">{project.warranty_end_date}</dd></div>
            <div><dt className="text-[var(--text-muted)]">Tình trạng bảo hành</dt><dd className="font-semibold text-[var(--foreground)]">{warrantyStatus(project.warranty_end_iso)}</dd></div>
          </dl>
          <div className="space-y-1 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-[11px] text-[var(--text-secondary)]">
            <p className="font-semibold text-[var(--foreground)]">Chính sách lưu trữ hồ sơ dự án</p>
            <p>Theo quy định vận hành nội bộ RoadGuard (quy tắc <strong>BR-45</strong>), toàn bộ ảnh khảo sát Drone, video hành trình, hồ sơ đo đạc và biên bản nghiệm thu được lưu trữ theo mốc <strong>hết hạn bảo hành + 5 năm</strong> (hoặc theo chính sách phiên bản đang áp dụng trên máy chủ).</p>
          </div>
        </div>
        </div>
        <section aria-label="Kết quả đánh giá lưu trữ" className="min-w-0 text-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-bold text-[var(--foreground)]">Tình trạng kiểm tra điều kiện lưu trữ</h4>
              <p className="text-[11px] text-[var(--text-muted)]">
                {isSupervisor
                  ? 'Kiểm tra lại nghĩa vụ bảo hành, căn cứ lưu trữ và lệnh phong tỏa cho từng tệp trong dự án (ghi nhận lượt đánh giá lịch sử mới, không tự động xóa tệp).'
                  : 'Chế độ chỉ xem cho Chỉ huy trưởng. Thao tác đánh giá lại và xác nhận căn cứ lưu trữ do Kỹ sư giám sát thực hiện.'}
              </p>
            </div>
            {isSupervisor && (
              <button type="button" disabled={evalBusy || evalLoading} onClick={() => { void runEvaluation() }} className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--hover-bg)] disabled:opacity-50 cursor-pointer shrink-0">{evalBusy ? 'Đang kiểm tra…' : 'Kiểm tra lại điều kiện lưu trữ'}</button>
            )}
          </div>
          {evalLoading && <p className="text-[var(--text-muted)]">Đang tải kết quả đánh giá...</p>}
          {evalError && (
            <p className="p-2 text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">Không tải được đánh giá lưu trữ: {evalError}</p>
          )}
          {!evalLoading && !evalError && !evalMeta && <p className="text-[var(--text-muted)]">Chưa có lượt kiểm tra điều kiện lưu trữ nào cho dự án này.</p>}
          {evalMeta && (
            <div className="space-y-2">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                Trạng thái lượt kiểm tra: <strong className="text-[var(--foreground)]">{retentionEvalStatusLabel(evalMeta.status)}</strong> · Chính sách <strong className="font-mono">{evalMeta.policyVersion}</strong> · Kiểm tra lúc {new Date(evalMeta.evaluatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
              </div>
              {evalItems.map((it) => {
                const isExpanded = activeFileId === it.fileId
                const detail = fileDetails[it.fileId]
                const needsBasis =
                  it.eligibility === 'WAITING_RETENTION_BASIS' ||
                  (it.reasonCodes || []).some((c) => c === 'BASIS_UNCONFIRMED' || c === 'BASIS_STALE') ||
                  (detail && !detail.basisHeadId)
                return (
                <div key={it.fileId} className="p-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--foreground)]" title={it.fileId}>Tệp #{it.fileId.slice(0, 8).toUpperCase()}</span>
                    <button type="button" onClick={() => { void showFile(it.fileId) }} className="text-xs font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer">
                      {isExpanded ? 'Thu gọn chi tiết' : isSupervisor && needsBasis ? 'Xem chi tiết & xác nhận căn cứ' : 'Xem chi tiết tệp'}
                    </button>
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">Tình trạng: <strong className="text-[var(--foreground)]">{retentionEligibilityLabel(it.eligibility)}</strong></div>
                  {it.reasonCodes?.length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                      {it.reasonCodes.map((code) => {
                        const d = describeRetentionReason(code)
                        return <li key={code}>{d.text || code}</li>
                      })}
                    </ul>
                  )}
                  <details className="text-[11px] text-[var(--text-muted)]">
                    <summary className="cursor-pointer">Thông tin kỹ thuật đối soát</summary>
                    <p className="mt-1 font-mono break-all">fileId: {it.fileId} · eligibility: {it.eligibility}{it.reasonCodes?.length ? ` · reasons: ${it.reasonCodes.join(', ')}` : ''}</p>
                  </details>
                  {isExpanded && fileInfo[it.fileId] && <div className="text-xs text-[var(--text-secondary)] mt-1 pt-1.5 border-t border-[var(--border)]">{fileInfo[it.fileId]}</div>}
                  {isExpanded && fileInfo[it.fileId] && (fileReasons[it.fileId] || []).length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-[11px] text-amber-700 dark:text-amber-300" aria-label="Lý do kiểm kê chưa đầy đủ">
                      {(fileReasons[it.fileId] || []).map((code) => { const d = describeRetentionReason(code); return (
                        <li key={code}>{d.text ? `${d.text} · Hướng xử lý: ${d.owner}` : code}</li>
                      ) })}
                    </ul>
                  )}
                  {isExpanded && isSupervisor && detail && !fileInfo[it.fileId]?.startsWith('Không đọc được') && needsBasis && (
                    detail.inventoryComplete === false || !detail.basisSnapshot ? (
                      <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                        Chưa thể xác nhận căn cứ lưu trữ vì dữ liệu kiểm kê hoặc phiên bản căn cứ của tệp chưa đầy đủ trên máy chủ.
                      </p>
                    ) : (
                      <RetentionBasisForm
                        projectId={project.project_id}
                        projectName={project.project_name}
                        warrantyEndDate={project.warranty_end_date}
                        fileId={it.fileId}
                        initialFile={fileDetails[it.fileId]}
                      />
                    )
                  )}
                </div>
                )
              })}
            </div>
          )}
        </section>
        </div>
        </div>

        {/* Footer actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-white/10 p-4 sm:px-6">
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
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
    </PageModalSlot>
  )
}
