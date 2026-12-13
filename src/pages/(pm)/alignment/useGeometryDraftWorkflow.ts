import { geometrySubmissionService } from '../../../api/services/geometrySubmissionService'
import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { refreshProjectFacts } from '../../../api/services/projectQueries'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { alignmentService, type GeometryDraftInput } from '../../../api/services/alignmentService'
import { acceptFreshDraftVersion, pendingDraftCommand, reviseRejectedDraftCommand, runDraftCommand } from '../../../api/services/geometryDraftCommands'
import { GeometryCommandUiError, geometryCommandErrorMessage } from '../../../api/services/geometryCommandErrors'
import type { useGeometryReadModel } from './useGeometryReadModel'
import { validateCoordinateDraft, RoadGuardDraftValidationError, type CoordinateDraftSource } from './roadGuardDraftImportHelpers'

export function confirmationIso(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new GeometryCommandUiError('Ngày giờ hiệu lực không hợp lệ theo Asia/Ho_Chi_Minh (+07:00).')
  const date = new Date(`${value}:00+07:00`)
  if (!Number.isFinite(date.getTime()) || new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 16) !== value) throw new GeometryCommandUiError('Ngày giờ hiệu lực không hợp lệ theo Asia/Ho_Chi_Minh (+07:00).')
  return date.toISOString()
}
export function readinessBlocker(ready: { ready: boolean; missingFields: string[]; errors: string[]; sampleOnly?: boolean } | null) {
  return !ready ? 'Chưa đọc readiness máy chủ.' : !ready.ready || ready.missingFields.length || ready.errors.length || ready.sampleOnly
    ? `Readiness chưa cho phép xác nhận. Thiếu: ${ready.missingFields.join(', ') || 'không có'}; lỗi: ${ready.errors.join(', ') || 'không có'}${ready.sampleOnly ? '; sampleOnly=true' : ''}.` : ''
}

type ReadModel = ReturnType<typeof useGeometryReadModel>
function confirmationVersion(projectId: string, draft: NonNullable<ReadModel['draft']>['data'], context: ReadModel['context']): string | null {
  if (context?.projectId !== projectId) throw new GeometryCommandUiError('Chưa đọc đúng context dự án.')
  if (draft.roadSectionId === null && draft.sourceKind === 'COORDINATES') return null
  const section = context.roadSections.find(road => road.roadSectionId === draft.roadSectionId)
  if (!draft.roadSectionId || !section?.currentVersionId) throw new GeometryCommandUiError('Chưa đọc được tuyến/phiên bản hiện tại từ context máy chủ.')
  return section.currentVersionId
}
export interface GeometryDraftForm {
  sectionId: string; profileId: string; origin: string; surveyWidth: string; widths: string; reason: string
}
const emptyForm: GeometryDraftForm = { sectionId: '', profileId: '', origin: '', surveyWidth: '', widths: '', reason: '' }
export function coordinateDraftInput(form: GeometryDraftForm, text: string, model: Pick<ReadModel, 'context' | 'profiles'>, fileDraft?: CoordinateDraftSource | null, requireReason = true): GeometryDraftInput {
  const context = model.context
  if (!context) throw new GeometryCommandUiError('Chưa tải được phạm vi tuyến và engineering CRS từ máy chủ.')
  if (context.engineeringUtmSrid == null) throw new GeometryCommandUiError('Dự án chưa cấu hình CRS kỹ thuật; chưa thể lưu tuyến. Bản nhập được giữ. Chưa có luồng cập nhật CRS dự án cũ trong màn hình này.')
  const roads = context.roadSections.filter(section => section.roadSectionId === form.sectionId)
  if (form.sectionId && roads.length !== 1) throw new GeometryCommandUiError('Hãy chọn đúng một tuyến từ phạm vi máy chủ đã trả về.')
  if (!form.sectionId && !fileDraft) throw new GeometryCommandUiError('Cần JSON có roadCode, roadName và thông số nguồn để lưu draft cấp project.')
  const road = roads[0]
  const profile = model.profiles.find(profile => profile.id === form.profileId && profile.projectId === context.projectId)
  const definition = profile?.definition
  if (fileDraft && (fileDraft.sourceCrs !== context.engineeringUtmSrid || ![32648, 32649].includes(fileDraft.sourceCrs))) {
    throw new GeometryCommandUiError('sourceCrs của Draft JSON không khớp engineering CRS dự án từ máy chủ.')
  }
  if (!fileDraft && (!definition || definition.sourceSrid !== context.engineeringUtmSrid || ![32648, 32649].includes(definition.sourceSrid) || definition.axisOrder !== 'EN' || definition.metresPerUnit !== 1)) {
    throw new GeometryCommandUiError('Cần hồ sơ CRS cùng engineering SRID, trục EN và đơn vị mét. Chưa có adapter được xác minh cho lựa chọn khác.')
  }
  if (!fileDraft && (!definition?.datum || !definition.projection || !definition.sourceReference || !/^[0-9a-f]{64}$/i.test(definition.sourceChecksum || '') || definition.sampleOnly !== false)) {
    throw new GeometryCommandUiError('Hồ sơ CRS chưa đủ nguồn hoặc chỉ là mẫu; không dùng làm dữ liệu tuyến chính thức.')
  }
  const rows = (value: string, count: number) => value.trim().split(/\r?\n/).map(line => {
    const cells = line.trim().split(/[,;\s]+/)
    if (cells.length !== count || cells.some(cell => !cell || !Number.isFinite(Number(cell)))) throw new GeometryCommandUiError('Mỗi dòng phải có đủ các số hữu hạn theo nhãn nhập.')
    return cells.map(Number)
  })
  const coordinates = rows(text, 2).map(([x, y]) => ({ x, y }))
  if (coordinates.length < 2 || coordinates.length > 100000) throw new GeometryCommandUiError('Tim tuyến cần 2–100000 điểm.')
  let length = 0
  for (let i = 1; i < coordinates.length; i++) {
    const distance = Math.hypot(coordinates[i].x - coordinates[i - 1].x, coordinates[i].y - coordinates[i - 1].y)
    if (!(distance > 0) || !Number.isFinite(distance)) throw new GeometryCommandUiError('Hai đỉnh liền kề phải khác nhau và có khoảng cách hữu hạn.')
    length += distance
  }
  if (!Number.isFinite(length)) throw new GeometryCommandUiError('Chiều dài không hợp lệ.')
  if (!form.origin.trim() || !Number.isFinite(Number(form.origin)) || !form.surveyWidth.trim() || !(Number(form.surveyWidth) > 0) || !Number.isFinite(Number(form.surveyWidth))) {
    throw new GeometryCommandUiError('Cần lý trình gốc, bề rộng khảo sát và lý do thay đổi có nguồn.')
  }
  let end = 0
  const widthRows = form.widths.trim()
    ? rows(form.widths, 3)
    : fileDraft
      ? fileDraft.widthProfile.map(w => [w.fromOffsetMeters, w.toOffsetMeters, w.widthMeters])
      : rows(form.widths, 3)
  const widthProfile = widthRows.map(([fromOffsetMeters, toOffsetMeters, widthMeters], idx) => {
    const snappedFrom = Math.abs(fromOffsetMeters - end) <= 1e-6 ? end : fromOffsetMeters
    const snappedTo = idx === widthRows.length - 1 && Math.abs(toOffsetMeters - length) <= 1e-2 ? length : toOffsetMeters
    if (snappedFrom !== end || !(snappedTo > snappedFrom) || !(widthMeters > 0) || widthMeters > Number(form.surveyWidth)) throw new GeometryCommandUiError('Các khoảng bề rộng phải liên tiếp và nằm trong bề rộng khảo sát.')
    end = snappedTo
    return { fromOffsetMeters: snappedFrom, toOffsetMeters: snappedTo, widthMeters }
  })
  if (Math.abs(end - length) > 1e-7) throw new GeometryCommandUiError('Khoảng bề rộng phải phủ đúng chiều dài tim tuyến đã nhập.')
  const input: GeometryDraftInput = { sourceKind: 'COORDINATES', sourceCrs: fileDraft ? fileDraft.sourceCrs : definition!.sourceSrid, stationOriginMeters: Number(form.origin), coordinates, widthProfile, surveyWidthMeters: Number(form.surveyWidth), changeReason: fileDraft ? form.reason : form.reason.trim(), roadCode: road ? road.code : fileDraft?.roadCode, roadName: fileDraft ? fileDraft.roadName : road?.name }
  if (requireReason && !form.reason.trim()) throw new GeometryCommandUiError('changeReason: cần PM nhập lý do cập nhật; GET draft không trả lý do gốc.')
  if (fileDraft) {
    try { validateCoordinateDraft(input, requireReason); return input }
    catch (error) { throw new GeometryCommandUiError(error instanceof RoadGuardDraftValidationError ? error.message : 'Không kiểm tra được bản chỉnh Draft JSON.') }
  }
  return input
}

export function useGeometryDraftWorkflow(projectId: string, model: ReadModel, coordinatesText: string, setCoordinatesText: (text: string) => void, showToast: (message: string) => void, sourceUnverified = false, fileDraft?: CoordinateDraftSource | null) {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const queryClient = useQueryClient()
  const [form, setForm] = useState<GeometryDraftForm>(emptyForm)
  const [reasonModalOpen, setReasonModalOpen] = useState(false)
  const [reasonError, setReasonError] = useState('')
  const [awaitingDraftId, setAwaitingDraftId] = useState('')
  const [hydrateReadError, setHydrateReadError] = useState(false)
  const acceptedDraft = useRef(''), acceptedVersion = useRef(''), awaitingAcknowledgement = useRef(false)
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  const [pending, setPending] = useState<ReturnType<typeof pendingDraftCommand>>(null)
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof alignmentService.previewGeometryDraft>> | null>(null)
  const [previewError, setPreviewError] = useState('')
  const autoPreview = useRef('')
  const [previewVersion, setPreviewVersion] = useState(''), [previewRouteVersion, setPreviewRouteVersion] = useState<string | null | undefined>(undefined)
  const [previewSectionId, setPreviewSectionId] = useState<string | null | undefined>(undefined)
  const [conflict, setConflict] = useState(false), [freshVersion, setFreshVersion] = useState(false)
  const [effectiveFrom, setEffectiveFrom] = useState(''), [confirmReason, setConfirmReason] = useState('')
  const [confirmModalOpen, setConfirmModalOpen] = useState(false), [confirmInputError, setConfirmInputError] = useState('')
  const selection = useRef({ projectId, draftId: model.draftId, version: model.draft?.etag, sectionId: model.draft?.data.roadSectionId, authEpoch })
  selection.current = { projectId, draftId: model.draftId, version: model.draft?.etag, sectionId: model.draft?.data.roadSectionId, authEpoch }
  const attempt = useRef(0), running = useRef(false), hydrated = useRef('')
  useEffect(() => {
    attempt.current++; running.current = false; hydrated.current = ''; acceptedDraft.current = ''; acceptedVersion.current = ''; awaitingAcknowledgement.current = false; setAwaitingDraftId(''); setHydrateReadError(false)
    setReasonModalOpen(false); setReasonError(''); setConfirmModalOpen(false); setConfirmInputError('')
    setForm(emptyForm); setCoordinatesText(''); setPreview(null); setPreviewVersion(''); setMessage(''); setBusy(false); setConflict(false); setFreshVersion(false); setEffectiveFrom(''); setConfirmReason('')
    try {
      const held = projectId ? pendingDraftCommand(projectId) : null
      setPending(held); setConflict(!!held?.conflict)
      if (held?.receipt && !model.draftId) {
        const receipt = held.receipt
        if (receipt.projectId === projectId && 'routeVersionId' in receipt && receipt.roadSectionId && held.command.kind === 'confirm') model.openConfirmed(held.command.draftId, receipt)
        else if (receipt.projectId === projectId && 'id' in receipt) model.openDraft(receipt.id)
      }
    }
    catch { setMessage('Không đọc được yêu cầu cũ. Cần đối chiếu trước khi gửi lệnh mới.'); setPending(null) }
    return () => { attempt.current++ }
  }, [projectId, authEpoch])
  useEffect(() => {
    attempt.current++; if (!awaitingAcknowledgement.current) { running.current = false; setBusy(false) }
    if (!model.draftId) { acceptedDraft.current = ''; acceptedVersion.current = ''; awaitingAcknowledgement.current = false; setAwaitingDraftId(''); setHydrateReadError(false) }
    setPreview(null); setPreviewVersion('')
    if (awaitingAcknowledgement.current && model.draftId === acceptedDraft.current || hydrated.current === model.draftId) return
    hydrated.current = ''
    setForm(emptyForm); setCoordinatesText('')
    setReasonModalOpen(false); setReasonError(''); setConfirmModalOpen(false); setConfirmInputError('')
  }, [model.draftId])
  useEffect(() => {
    const draft = model.draft?.data
    if ((awaitingAcknowledgement.current || hydrateReadError) && model.draftId === acceptedDraft.current) {
      if (model.draftLoading) return
      const sameDraft = draft?.id === acceptedDraft.current && draft.projectId === projectId
      if (sameDraft || model.draftError) {
        awaitingAcknowledgement.current = false; setAwaitingDraftId(''); running.current = false; setBusy(false)
        hydrated.current = acceptedDraft.current // The unsent input remains owned by the user.
        if (!sameDraft) {
          setHydrateReadError(true)
          const text = 'Đã lưu thành công nhưng chưa tải lại được bản nháp. Bản nhập được giữ; hãy thử đọc lại.'
          setMessage(text); showToast(text)
        } else {
          setHydrateReadError(false)
          const matches = acceptedVersion.current === 'CONFIRMED' ? draft!.status === 'CONFIRMED' : model.draft?.etag === acceptedVersion.current
          if (!matches) {
            setConflict(true); setFreshVersion(false); setPreview(null); setPreviewVersion('')
            const text = 'Đã lưu; bản nháp vừa đọc có phiên bản khác. Bản nhập được giữ để đối chiếu.'
            setMessage(text); showToast(text)
          } else setMessage(acceptedVersion.current === 'CONFIRMED' ? 'Đã đọc lại hồ sơ đã xác nhận từ máy chủ.' : '')
        }
        return
      }
      return
    }
    if (!draft || draft.projectId !== projectId || draft.id !== model.draftId || hydrated.current === draft.id) return
    hydrated.current = draft.id
    setForm(old => ({ ...old, sectionId: draft.roadSectionId || '', origin: Number.isFinite(draft.stationOriginMeters) ? String(draft.stationOriginMeters) : '', surveyWidth: Number.isFinite(draft.surveyWidthMeters) ? String(draft.surveyWidthMeters) : '', widths: (draft.widthProfile || []).map(w => `${w.fromOffsetMeters}, ${w.toOffsetMeters}, ${w.widthMeters}`).join('\n') }))
    if (draft.sourceKind === 'COORDINATES') setCoordinatesText((draft.editedCoordinates || draft.originalCoordinates || []).map(p => `${p.x}, ${p.y}`).join('\n'))
  }, [model.draft, model.draftId, model.draftLoading, model.draftError, projectId])
  useEffect(() => {
    if (!pending) return
    if (pending.command.kind === 'confirm') {
      setConfirmReason(pending.command.input.reason || '')
      const date = new Date(pending.command.input.effectiveFrom)
      if (Number.isFinite(date.getTime())) setEffectiveFrom(new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 16))
      return
    }
    const input = pending.command.input
    setForm(old => ({ ...old, sectionId: pending.command.kind === 'create' ? pending.command.sectionId || '' : model.draft?.data.roadSectionId || '', origin: String(input.stationOriginMeters), surveyWidth: String(input.surveyWidthMeters), widths: input.widthProfile.map(w => `${w.fromOffsetMeters}, ${w.toOffsetMeters}, ${w.widthMeters}`).join('\n'), reason: input.changeReason || '' }))
    setCoordinatesText((input.coordinates || []).map(p => `${p.x}, ${p.y}`).join('\n'))
  }, [pending])
  const draft = model.draft?.data
  const draftVersion = model.draft?.etag
  let saveReason = ''
  let input: GeometryDraftInput | null = null
  try {
    if (hydrateReadError) throw new GeometryCommandUiError('Bản nháp đã lưu nhưng chưa tải lại được. Hãy thử đọc lại trước khi gửi lệnh mới.')
    if (awaitingDraftId) throw new GeometryCommandUiError('Đang nạp đúng bản nháp vừa lưu. Chưa gửi lệnh mới.')
    if (user?.role !== RoleCode.PROJECT_MANAGER) throw new GeometryCommandUiError('Chỉ PM được lưu hoặc sửa bản nháp.')
    if (model.draftId && (!draft || draft.id !== model.draftId || draft.projectId !== projectId)) throw new GeometryCommandUiError('Cần đọc đúng bản nháp trước khi sửa.')
    if (model.submissionLoading || model.submissionError || !model.submissionReady || model.submission && model.submission.status !== 'CONFIRMED' && (model.submission.status !== 'REJECTED' || model.submission.draftId !== model.draftId)) throw new GeometryCommandUiError(model.submissionError || 'Đang đọc hoặc hồ sơ dự án đã trình; không được sửa/tạo thay thế.')
    if (draft && !['DRAFT','REJECTED'].includes(draft.status || '')) throw new GeometryCommandUiError('Bản nháp đã xác nhận, không được sửa.')
    if (draft && draft.sourceKind !== 'COORDINATES') throw new GeometryCommandUiError('Bản nháp dùng hình học native; hồ sơ đọc chưa đủ thông tin tuyến và hiệu chỉnh để sửa an toàn.')
    if (draft && !model.draft?.etag) throw new GeometryCommandUiError('Chưa đọc được phiên bản bản nháp.')
    if (sourceUnverified && !fileDraft) throw new GeometryCommandUiError('Đã đọc tệp, chưa lưu: chưa có mapping hệ tọa độ, trục và đơn vị được xác minh cho tệp này.')
    if (model.context?.projectId !== projectId) throw new GeometryCommandUiError('Chưa tải đúng context dự án từ máy chủ.')
    if (draft && (form.sectionId !== (draft.roadSectionId || ''))) throw new GeometryCommandUiError('Tuyến đích phải khớp road section của bản nháp đang sửa.')
    if(model.newSectionDraft && (!model.newDraftAllowed||!model.newDraftTargetValid||form.sectionId!==model.newSectionDraft))throw new GeometryCommandUiError('Đoạn đường, quyền hoặc hồ sơ trình của bản nháp mới chưa hợp lệ. Hãy đọc lại.')
    input = coordinateDraftInput(form, coordinatesText, model, fileDraft, false)
  } catch (error) { saveReason = error instanceof GeometryCommandUiError ? error.message : 'Không kiểm tra được bản nhập. Hãy kiểm tra lại thông tin nguồn.' }
  const saveDisabledReason = saveReason
  if (!saveReason && !form.reason.trim()) saveReason = 'changeReason: cần PM nhập lý do cập nhật; GET draft không trả lý do gốc.'
  let contextReason = '', currentRouteVersion: string | null | undefined
  try { if (draft) currentRouteVersion = confirmationVersion(projectId, draft, model.context) }
  catch (error) { contextReason = (error as Error).message }
  const readiness = model.readiness
  const confirmGate = hydrateReadError ? 'Hồ sơ đã lưu nhưng chưa tải lại được. Hãy thử đọc lại.' : user?.role !== RoleCode.SUPERVISOR ? 'Chỉ Giám sát được xác nhận.'
    : draft?.status === 'CONFIRMED' ? 'Hồ sơ đã được xác nhận từ máy chủ.'
    : !draft || draft.id !== model.draftId || draft.projectId !== projectId || draft.status !== 'SUBMITTED' || !model.draft?.etag ? 'Cần hồ sơ SUBMITTED và phiên bản từ máy chủ.'
    : model.submissionError || model.submissionLoading || model.submission?.draftId !== draft.id || model.submission?.status !== 'SUBMITTED' ? 'Cần lookup đúng hồ sơ SUBMITTED của dự án.'
    : contextReason ? contextReason
    : readinessBlocker(readiness) ? readinessBlocker(readiness)
    : previewError ? previewError
    : !preview || previewVersion !== model.draft.etag || previewSectionId !== draft.roadSectionId || previewRouteVersion !== currentRouteVersion ? 'Đang tải và kiểm tra hồ sơ đã trình từ máy chủ.' : ''
  const begin = () => {
    if (running.current || awaitingAcknowledgement.current) return null
    running.current = true; setBusy(true)
    const id = ++attempt.current, selected = { ...selection.current }
    return () => attempt.current === id && selection.current.projectId === selected.projectId && selection.current.draftId === selected.draftId && selection.current.authEpoch === selected.authEpoch && selection.current.sectionId === selected.sectionId && useAuthStore.getState().authEpoch === selected.authEpoch
  }
  const notify = (text: string) => { setMessage(text); showToast(text) }
  const failure = async (error: any, current: () => boolean) => {
    if (!current()) return
    console.warn('[Geometry command]', { status: error?.response?.status, code: error?.response?.data?.code, correlationId: error?.response?.data?.correlationId })
    let held: ReturnType<typeof pendingDraftCommand>
    try { held = pendingDraftCommand(projectId) } catch { notify('Không đọc được yêu cầu đang chờ. Cần đối chiếu trước khi gửi lệnh mới.'); return }
    setPending(held)
    const status = error?.response?.status
    const text = geometryCommandErrorMessage(error, useAuthStore.getState().isAuthenticated, held)
    if (confirmModalOpen) setConfirmInputError(text)
    if (reasonModalOpen) setReasonError(text)
    if ([409, 412, 428].includes(status)) {
      setConflict(true); setFreshVersion(false); setPreview(null); setPreviewVersion('')
      try {
        if (model.draftId) await alignmentService.getGeometryDraft(projectId, model.draftId, model.draft?.data.roadSectionId)
        await alignmentService.readProjectContext(projectId)
        if (current()) { setFreshVersion(true); model.retry() }
      } catch { /* The draft input remains untouched; explicit retry stays available. */ }
      if (!current()) return
      notify(text)
    } else notify(text)
  }
  const complete = async (result: Awaited<ReturnType<typeof runDraftCommand>>, current: () => boolean) => {
    if (result.kind === 'confirm' && useAuthStore.getState().authEpoch === authEpoch) {
      refreshProjectFacts(queryClient, authEpoch, user?.id, user?.role, projectId)
    }
    if (!current()) return
    setReasonModalOpen(false); setReasonError(''); setConfirmModalOpen(false); setConfirmInputError('')
    setPending(null); setPreview(null); setPreviewVersion(''); setHydrateReadError(false); awaitingAcknowledgement.current = true
    if (result.kind === 'confirm') { acceptedDraft.current = result.draftId; acceptedVersion.current = 'CONFIRMED'; setAwaitingDraftId(result.draftId); model.openConfirmed(result.draftId, result.geometry) }
    else { acceptedDraft.current = result.draft.data.id; acceptedVersion.current = result.draft.etag; setAwaitingDraftId(result.draft.data.id); model.openDraft(result.draft.data.id) }
    model.retry()
    notify(result.kind === 'confirm' ? 'Đã xác nhận và đọc lại geometry từ máy chủ.' : 'Đã lưu và đọc lại bản nháp từ máy chủ. Chưa xác nhận tuyến.')
  }
  const save = async (submitReason = false) => {
    if (awaitingAcknowledgement.current || selection.current.draftId !== model.draftId || selection.current.version !== draftVersion) { notify('Đang nạp đúng bản nháp vừa lưu. Chưa gửi lệnh mới.'); return }
    if (saveDisabledReason || !input || pending || conflict) { notify(saveDisabledReason || 'Cần đối chiếu yêu cầu hoặc phiên bản cũ trước.'); return }
    if (!form.reason.trim()) {
      setReasonModalOpen(true)
      if (submitReason) setReasonError('Vui lòng nhập lý do cập nhật, không chỉ khoảng trắng.')
      return
    }
    const current = begin(); if (!current) return
    try {
      if(model.newSectionDraft){const [context,lookup]=await Promise.all([alignmentService.readProjectContext(projectId),geometrySubmissionService.read(projectId, { fresh: true })]);if(!current())return;if(context.projectId!==projectId||context.accessRole!=='PM'||context.status==='CLOSED'||lookup && lookup.status!=='CONFIRMED'||!context.roadSections.some(r=>r.roadSectionId===model.newSectionDraft&&r.currentVersionId===model.newDraftVersion)||form.sectionId!==model.newSectionDraft)throw new GeometryCommandUiError('Điều kiện lập nháp đã thay đổi; bản nhập được giữ, cần đọc lại trước khi lưu.')}
      await complete(await runDraftCommand(projectId, draft ? { kind: 'update', sectionId: draft.roadSectionId ?? null, draftId: draft.id, etag: draftVersion!, input } : { kind: 'create', sectionId: form.sectionId, input }), current) }
    catch (error) { await failure(error, current) }
    finally { if (current() && !awaitingAcknowledgement.current) { running.current = false; setBusy(false) } }
  }
  const retryCommand = async () => {
    const current = begin(); if (!current) return
    try { await complete(await runDraftCommand(projectId), current) }
    catch (error) { await failure(error, current) }
    finally { if (current() && !awaitingAcknowledgement.current) { running.current = false; setBusy(false) } }
  }
  const loadPreview = async () => {
    if (![RoleCode.PROJECT_MANAGER, RoleCode.SUPERVISOR].includes(user?.role as RoleCode)) { notify('Chỉ PM hoặc Giám sát được xem trước tuyến.'); return }
    if (!draft || !model.draft?.etag || pending || conflict) { notify('Cần bản nháp đã đọc và giải quyết yêu cầu cũ trước khi xem trước.'); return }
    const current = begin(); if (!current) return
    setPreviewError(''); setPreview(null); setPreviewVersion(''); setPreviewRouteVersion(undefined); setPreviewSectionId(undefined)
    try {
      const value = await alignmentService.previewGeometryDraft(projectId, draft.id, model.draft.etag, draft.roadSectionId)
      if (!Number.isFinite(value?.lengthMeters) || !(value.lengthMeters > 0)) throw new GeometryCommandUiError('Preview chưa có chiều dài hợp lệ từ máy chủ.')
      const ready = await alignmentService.readDraftReadiness(projectId, draft.id)
      const context = await alignmentService.readProjectContext(projectId)
      const routeVersion = confirmationVersion(projectId, draft, context)
      if (current()) { setPreviewRouteVersion(routeVersion); setPreviewSectionId(draft.roadSectionId) }
      if (current() && selection.current.version === model.draft.etag) { setPreview(value); setPreviewVersion(model.draft.etag); model.setReadiness(ready); notify(`Đã đọc preview/readiness từ máy chủ. Preview chưa phải xác nhận tuyến. ${readinessBlocker(ready)}`) }
    } catch (error: any) {
      if (current() && selection.current.version === draftVersion) {
        const text = geometryCommandErrorMessage(error, useAuthStore.getState().isAuthenticated, null)
        setPreviewError(text); notify(text)
        if ([409, 412, 428].includes(error?.response?.status)) model.retry()
      }
    }
    finally { if (current() && !awaitingAcknowledgement.current) { running.current = false; setBusy(false) } }
  }
  const confirm = async () => {
    if (confirmGate || pending || conflict) { notify(confirmGate || 'Cần đối chiếu yêu cầu/phiên bản cũ trước.'); return }
    let effectiveIso: string
    try { effectiveIso = confirmationIso(effectiveFrom); if (!confirmReason.trim()) throw new Error('Cần lý do xác nhận, không chỉ khoảng trắng.') }
    catch (error) { setConfirmModalOpen(true); setConfirmInputError((error as Error).message); return }
    const current = begin(); if (!current) return
    try {
      const lookup = await geometrySubmissionService.read(projectId, { fresh: true })
      if (!current()) return
      if (!lookup || lookup.draftId !== draft!.id || lookup.status !== 'SUBMITTED') throw new GeometryCommandUiError('Hồ sơ trình đã thay đổi; đọc lại trước khi xác nhận.')
      const [fresh, ready, context] = await Promise.all([alignmentService.getGeometryDraft(projectId, draft!.id, draft!.roadSectionId), alignmentService.readDraftReadiness(projectId, draft!.id), alignmentService.readProjectContext(projectId)])
      if (!current()) return
      const routeVersion = confirmationVersion(projectId, fresh.data, context)
      if (fresh.etag !== previewVersion || selection.current.version !== previewVersion || fresh.data.roadSectionId !== previewSectionId || routeVersion !== previewRouteVersion) {
        setConflict(true); setFreshVersion(true); model.retry(); throw new GeometryCommandUiError('Phiên bản đã thay đổi. Hãy xem lại trước khi xác nhận.')
      }
      if (fresh.data.projectId !== projectId || fresh.data.id !== draft!.id || fresh.data.roadSectionId !== draft!.roadSectionId || fresh.data.status !== 'SUBMITTED') throw new GeometryCommandUiError('Hồ sơ không còn đúng project/tuyến/trạng thái SUBMITTED.')
      if (readinessBlocker(ready)) { model.setReadiness(ready); throw new GeometryCommandUiError(readinessBlocker(ready)) }
      await complete(await runDraftCommand(projectId, { kind: 'confirm', sectionId: draft!.roadSectionId ?? null, draftId: draft!.id, etag: fresh.etag, input: { expectedCurrentVersionId: routeVersion, effectiveFrom: effectiveIso, reason: confirmReason.trim() } }), current)
    } catch (error) { await failure(error, current) }
    finally { if (current() && !awaitingAcknowledgement.current) { running.current = false; setBusy(false) } }
  }
  const previewKey = `${authEpoch}:${projectId}:${model.draftId}:${draftVersion}:${draft?.status}:${draft?.roadSectionId}:${currentRouteVersion}`
  useEffect(() => {
    if (user?.role !== RoleCode.SUPERVISOR || draft?.status !== 'SUBMITTED' || !model.submissionReady || model.submissionLoading || model.submissionError || model.submission?.draftId !== draft.id || model.submission?.status !== 'SUBMITTED' || model.context?.projectId !== projectId || model.draftLoading || pending || conflict || busy || autoPreview.current === previewKey) return
    autoPreview.current = previewKey
    void loadPreview()
  }, [previewKey, user?.role, model.submissionReady, model.submissionLoading, model.submissionError, model.submission, model.context, model.draftLoading, pending, conflict, busy])
  const reviewConflict = async () => {
    const current = begin(); if (!current) return
    setFreshVersion(false)
    try {
      if (model.draftId) await alignmentService.getGeometryDraft(projectId, model.draftId, model.draft?.data.roadSectionId)
      await alignmentService.readProjectContext(projectId)
      if (current()) { setFreshVersion(true); model.retry() }
    } catch { if (current()) notify('Chưa đọc được phiên bản mới. Bản nhập vẫn được giữ.') }
    finally { if (current() && !awaitingAcknowledgement.current) { running.current = false; setBusy(false) } }
  }
  const retryHydrate = () => {
    if (!hydrateReadError || running.current || awaitingAcknowledgement.current || model.draftLoading) return
    awaitingAcknowledgement.current = true; setAwaitingDraftId(acceptedDraft.current)
    setHydrateReadError(false); setBusy(true); model.retry()
  }
  const acceptVersion = () => {
    if (!freshVersion || pending?.duplicate || model.draftLoading || !model.context || model.draftId && !model.draft) return
    if (pending) acceptFreshDraftVersion(projectId)
    setPending(null); setConflict(false); setPreview(null); setPreviewVersion(''); notify('Đã giữ bản nhập và chọn phiên bản máy chủ mới. Hãy kiểm tra rồi lưu/xem trước lại.')
  }
  const reviseRejected = () => { reviseRejectedDraftCommand(projectId); setPending(null); notify('Đã giữ bản nhập để sửa sau lỗi từ chối. Hãy kiểm tra nội dung trước khi lưu ý định mới.') }
  const openConfirm = () => { if (confirmGate || pending || conflict || running.current) { notify(confirmGate || 'Cần đối chiếu yêu cầu/phiên bản cũ.'); return }; setConfirmInputError(''); setConfirmModalOpen(true) }
  const cancelConfirm = () => { if (!running.current) { setConfirmModalOpen(false); setConfirmInputError('') } }
  const cancelReason = () => { if (!running.current) { setReasonModalOpen(false); setReasonError('') } }
  return { form, setForm, awaitingDraftId, reasonModalOpen, reasonError, cancelReason, saveDisabledReason, busy, message, hydrateReadError, retryHydrate, pending, conflict, freshVersion, saveReason, confirmReason: confirmGate, confirmModalOpen, confirmInputError, openConfirm, cancelConfirm, setConfirmInputError, save, confirm, loadPreview, previewError, reviewNeedsRetry: !!previewError || !!contextReason || !!model.draftError || !!preview && !!readinessBlocker(readiness), retryPreview: () => { if (contextReason || model.draftError) { autoPreview.current = ''; model.retry() } else { autoPreview.current = previewKey; void loadPreview() } }, retryCommand, reviseRejected, reviewConflict, acceptVersion, preview, effectiveFrom, setEffectiveFrom, reason: confirmReason, setReason: setConfirmReason }
}
