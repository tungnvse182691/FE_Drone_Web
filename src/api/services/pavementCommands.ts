import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { pavementService, type AsBuiltLayoutInput, type PavementLayoutInput, type PavementLayoutView, type PavementPins, type PavementPlanInput } from './pavementService'

export function sameLayout(a: PavementLayoutInput, b: PavementLayoutInput): boolean {
  const keys = ['stripWidthMeters', 'slabLengthMeters', 'slabThicknessCentimeters', 'contractionJointSpacingMeters', 'expansionJointSpacingMeters', 'expansionJointGapMillimeters'] as const
  return keys.every(key => (a[key] ?? null) === (b[key] ?? null)) && a.widthProfile.length === b.widthProfile.length && a.widthProfile.every((w, i) => ['fromOffsetMeters', 'toOffsetMeters', 'widthMeters'].every(key => w[key as keyof typeof w] === b.widthProfile[i][key as keyof typeof w]))
}
interface Pending { key: string; pins: PavementPins; input: PavementPlanInput; receipt?: { id: string; contentHash: string }; rejected?: boolean }
const busy = new Set<string>()
function journal(projectId: string) {
  const state = useAuthStore.getState()
  if (!state.isAuthenticated || !state.user) throw new Error('Chưa có phiên đăng nhập hợp lệ.')
  return `rg_pavement_command_${state.user.id}_${projectId}`
}
export function pendingPavement(projectId: string): Pending | null {
  const raw = sessionStorage.getItem(journal(projectId))
  if (!raw) return null
  const value = JSON.parse(raw) as Pending
  if (!value.key || value.pins?.projectId !== projectId || !value.pins.routeVersionId || !value.pins.segmentSetId || !value.input?.layout) throw new Error('Không đọc được command pavement đang chờ; cần đối chiếu trước khi ghi.')
  return value
}
export async function replayPavement(projectId: string): Promise<PavementLayoutView> {
  const state = useAuthStore.getState(), key = journal(projectId), actor = state.user!.id, epoch = state.authEpoch
  if (state.user?.role !== RoleCode.PROJECT_MANAGER) throw new Error('Chỉ PM được lưu cấu hình tấm/khe.')
  if (pendingAsBuilt(projectId)) throw new Error('Đang có lệnh hoàn công chờ đối chiếu; cần đối chiếu trước.')
  const current = () => { const now = useAuthStore.getState(); if (now.authEpoch !== epoch || now.user?.id !== actor || !now.isAuthenticated) throw new Error('Phiên thay đổi; bỏ kết quả pavement cũ.') }
  if (busy.has(key)) throw new Error('Đang đối chiếu lệnh lưu tấm/khe.')
  const held = pendingPavement(projectId)
  if (!held || held.rejected) throw new Error('Không có lệnh lịch sử có thể đối chiếu.')
  busy.add(key)
  try {
    if (!held.receipt) {
      const receipt = await pavementService.create(held.pins, held.input, held.key)
      current()
      // Persist receipt before validating/readback: never create again after acceptance.
      held.receipt = { id: receipt?.id, contentHash: receipt?.contentHash }
      sessionStorage.setItem(key, JSON.stringify(held))
      if (receipt.projectId !== projectId || receipt.routeVersionId !== held.pins.routeVersionId || receipt.segmentSetId !== held.pins.segmentSetId) throw new Error('Receipt pavement sai phạm vi; cần đối chiếu, không POST lại.')
    }
    if (!held.receipt.id) throw new Error('Receipt thiếu layoutId; không POST lại. Cần đối chiếu máy chủ.')
    const result = await pavementService.read(projectId, held.receipt.id)
    current()
    if (result.kind !== 'PLANNED' || result.routeVersionId !== held.pins.routeVersionId || result.segmentSetId !== held.pins.segmentSetId || result.contentHash !== held.receipt.contentHash || !result.layout || !sameLayout(result.layout, held.input.layout) || result.geometry.displayToleranceMeters !== held.input.displayToleranceMeters) throw new Error('Readback pavement không khớp command/receipt; giữ yêu cầu để đối chiếu.')
    verifyPavementGeometry(result)
    // Keep acceptance durable until the caller also resolves the route and renders the snapshot.
    return result
  } catch (error: any) {
    if (!held.receipt && [400, 422].includes(error?.response?.status)) { current(); held.rejected = true; sessionStorage.setItem(key, JSON.stringify(held)) }
    throw error
  } finally { busy.delete(key) }
}

export function completePavement(projectId: string, result: PavementLayoutView): void {
  const key = journal(projectId), held = pendingPavement(projectId)
  if (useAuthStore.getState().user?.role !== RoleCode.PROJECT_MANAGER || busy.has(key) ||
    !held?.receipt || held.receipt.id !== result.id || held.receipt.contentHash !== result.contentHash ||
    result.projectId !== projectId || result.routeVersionId !== held.pins.routeVersionId || result.segmentSetId !== held.pins.segmentSetId) throw new Error('Chưa đối chiếu đúng snapshot pavement; giữ receipt, không tạo lại.')
  sessionStorage.removeItem(key)
}

export function verifyPavementGeometry(value: PavementLayoutView): void {
  const cells = value.geometry.plan?.cells, slabs = value.geometry.slabs
  if (!cells?.length || cells.length !== slabs.length || new Set(slabs.map(slab => slab.key)).size !== slabs.length) throw new Error('Geometry server thiếu cell/tấm, sai số lượng hoặc trùng mã tấm.')
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i], slab = slabs[i]
    if (cell.sequence !== i + 1 || slab.plannedSequence !== cell.sequence || slab.key !== String(cell.sequence) ||
      ![cell.fromOffsetMeters, cell.toOffsetMeters, cell.fromLateralMeters, cell.toLateralMeters].every(Number.isFinite) ||
      !(slab.lengthMeters! > 0) || !(slab.widthMeters! > 0) || slab.footprint.length < 4 ||
      !slab.footprint.every(point => Number.isFinite(point.x) && Number.isFinite(point.y)) ||
      slab.footprint[0].x !== slab.footprint[slab.footprint.length - 1].x || slab.footprint[0].y !== slab.footprint[slab.footprint.length - 1].y) throw new Error('Geometry server sai thứ tự, mã, kích thước hoặc footprint của tấm.')
  }
}

function validateAsBuilt(input: AsBuiltLayoutInput, source: PavementLayoutView): void {
  if (source.kind !== 'PLANNED' || input.sourcePlanId !== source.id || !/^[a-f0-9]{64}$/i.test(source.contentHash)) throw new Error('Phải chọn đúng PLANNED nguồn đã đọc từ máy chủ.')
  if (!input.reason?.trim() || input.reason.trim().length > 2000) throw new Error('Lý do hoàn công: bắt buộc, tối đa 2000 ký tự.')
  validateAsBuiltSlabs(input.slabs, source)
}
function validateAsBuiltSlabs(slabs: AsBuiltLayoutInput['slabs'], source: PavementLayoutView): void {
  if (!Array.isArray(slabs) || slabs.length < 1 || slabs.length > 10000) throw new Error('Cần từ 1 đến 10000 tấm thực tế.')
  const keys = new Set<string>(); let vertices = 0
  for (const [i, slab] of slabs.entries()) {
    const fail = (field: string) => { throw new Error(`Tấm ${i + 1} (${slab?.key || 'chưa có mã'}): ${field}`) }
    if (!slab || !slab.key?.trim() || !/^[!-~]{1,80}$/.test(slab.key) || keys.has(slab.key)) fail('mã bắt buộc, duy nhất, tối đa 80 ký tự ASCII hiển thị.')
    keys.add(slab.key)
    if (!slab.source?.trim() || slab.source.length > 80) fail('nguồn ghi nhận bắt buộc, tối đa 80 ký tự.')
    if (slab.plannedSequence != null && (!Number.isInteger(slab.plannedSequence) || !source.geometry.slabs.some(s => s.plannedSequence === slab.plannedSequence))) fail('sequence không thuộc PLANNED nguồn.')
    for (const n of [slab.lengthMeters, slab.widthMeters]) if (n != null && (!Number.isFinite(n) || n <= 0)) fail('kích thước đã nhập phải hữu hạn và lớn hơn 0.')
    if ((slab.lengthMeters == null || slab.widthMeters == null) && (!slab.dimensionUnknownReason?.trim() || slab.dimensionUnknownReason.length > 500)) fail('cần lý do chưa biết kích thước, tối đa 500 ký tự.')
    if (slab.sourceFileId != null && !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(slab.sourceFileId)) fail('sourceFileId phải là ID tệp hợp lệ hoặc để trống.')
    const ring = slab.footprint
    if (!Array.isArray(ring) || ring.length < 4 || ring.length > 8195 || ring.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y))) fail('footprint cần 4–8195 điểm X/Y hữu hạn.')
    if (ring[0].x !== ring[ring.length - 1].x || ring[0].y !== ring[ring.length - 1].y) fail('footprint phải khép kín; nhập lại điểm đầu ở cuối.')
    let area = 0
    for (let j = 1; j < ring.length; j++) area += (ring[j - 1].x - ring[0].x) * (ring[j].y - ring[0].y) - (ring[j].x - ring[0].x) * (ring[j - 1].y - ring[0].y)
    if (!Number.isFinite(area) || area === 0) fail('footprint phải có diện tích dương; máy chủ kiểm polygon hợp lệ.')
    vertices += ring.length
  }
  if (vertices > 1000000) throw new Error('Footprint vượt tổng 1000000 đỉnh.')
}
interface AsBuiltPending { key: string; pins: PavementPins; sourcePlanId: string; sourceHash: string; input: AsBuiltLayoutInput; receipt?: { id: string; contentHash: string }; rejected?: boolean }
export function pendingAsBuilt(projectId: string): AsBuiltPending | null {
  const raw = sessionStorage.getItem(`${journal(projectId)}_asbuilt`)
  if (!raw) return null
  const held = JSON.parse(raw) as AsBuiltPending
  if (!held.key || held.pins?.projectId !== projectId || held.input?.sourcePlanId !== held.sourcePlanId || !Array.isArray(held.input?.slabs) || !/^[a-f0-9]{64}$/i.test(held.sourceHash)) throw new Error('Journal hoàn công không hợp lệ; cần đối chiếu trước khi ghi.')
  return held
}
export async function replayAsBuilt(projectId: string): Promise<PavementLayoutView> {
  const state = useAuthStore.getState(), key = `${journal(projectId)}_asbuilt`, actor = state.user!.id, epoch = state.authEpoch
  const current = () => { const now = useAuthStore.getState(); if (!now.isAuthenticated || now.user?.id !== actor || now.authEpoch !== epoch) throw new Error('Phiên thay đổi; bỏ kết quả hoàn công cũ.') }
  if (state.user?.role !== RoleCode.PROJECT_MANAGER) throw new Error('Chỉ PM được ghi hoàn công.')
  if (busy.has(key) || pendingPavement(projectId)) throw new Error('Có lệnh pavement đang chờ; cần đối chiếu trước.')
  const held = pendingAsBuilt(projectId)
  if (!held || held.rejected) throw new Error('Không có lệnh lịch sử có thể đối chiếu.')
  busy.add(key)
  try {
    if (!held.receipt) {
      const source = await pavementService.read(projectId, held.sourcePlanId); current()
      if (source.routeVersionId !== held.pins.routeVersionId || source.segmentSetId !== held.pins.segmentSetId || source.contentHash !== held.sourceHash) throw new Error('PLANNED nguồn thay đổi; đối chiếu lại, không tự thay hash.')
      validateAsBuilt(held.input, source)
      await pavementService.layoutRoute(projectId, source, held.pins.roadSectionId, held.pins.routeVersionId, held.pins.segmentSetId); current()
      const receipt = await pavementService.createAsBuilt(projectId, held.input, held.sourceHash, held.key); current()
      held.receipt = { id: receipt?.id, contentHash: receipt?.contentHash }
      sessionStorage.setItem(key, JSON.stringify(held))
    }
    if (!held.receipt.id) throw new Error('Receipt thiếu layoutId; không POST lại, cần đối chiếu máy chủ.')
    const result = await pavementService.read(projectId, held.receipt.id); current()
    if (result.kind !== 'AS_BUILT' || result.sourcePlanId !== held.sourcePlanId || result.routeVersionId !== held.pins.routeVersionId || result.segmentSetId !== held.pins.segmentSetId || result.contentHash !== held.receipt.contentHash || !/^[a-f0-9]{64}$/i.test(result.contentHash) || result.geometry.plan != null || result.geometry.slabs.length !== held.input.slabs.length) throw new Error('Readback AS_BUILT sai loại/nguồn/pin/hash hoặc số tấm; giữ receipt.')
    for (const slab of held.input.slabs) {
      const matches = result.geometry.slabs.filter(s => s.key === slab.key), actual = matches[0]
      if (matches.length !== 1 || ['plannedSequence','lengthMeters','widthMeters','dimensionUnknownReason','source','sourceFileId'].some(k => {
        const a = (actual as any)[k] ?? null, b = (slab as any)[k] ?? null
        return k === 'sourceFileId' && typeof a === 'string' && typeof b === 'string' ? a.toLowerCase() !== b.toLowerCase() : a !== b
      }) || !Array.isArray(actual.footprint) || actual.footprint.length !== slab.footprint.length || actual.footprint.some((p, i) => !p || p.x !== slab.footprint[i].x || p.y !== slab.footprint[i].y)) throw new Error(`Readback tấm ${slab.key} không khớp dữ liệu hoàn công; giữ receipt.`)
    }
    return result
  } catch (error: any) {
    if (!held.receipt && [400,403,404,409,412,422].includes(error?.response?.status)) { current(); held.rejected = true; sessionStorage.setItem(key, JSON.stringify(held)) }
    throw error
  } finally { busy.delete(key) }
}
export function completeAsBuilt(projectId: string, result: PavementLayoutView): void {
  const key = `${journal(projectId)}_asbuilt`, held = pendingAsBuilt(projectId)
  if (useAuthStore.getState().user?.role !== RoleCode.PROJECT_MANAGER || busy.has(key) || !held?.receipt || held.receipt.id !== result.id || held.receipt.contentHash !== result.contentHash || result.projectId !== projectId || result.sourcePlanId !== held.sourcePlanId || result.routeVersionId !== held.pins.routeVersionId || result.segmentSetId !== held.pins.segmentSetId) throw new Error('Chưa đối chiếu đúng hoàn công; giữ receipt.')
  sessionStorage.removeItem(key)
}
