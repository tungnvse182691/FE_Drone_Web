import type { PolicyDraftInput, PolicyMethod, PolicyMode } from '../../../api/services/projectFastTrackPolicyService'
import { parseFieldDueAt } from '../../../utils/fieldDueAt'

export const policyCodes = ['POTHOLE', 'LONGITUDINAL_CRACK', 'TRANSVERSE_CRACK', 'ALLIGATOR_CRACK', 'OBLIQUE_CRACK', 'REPAIR_PATCH'] as const
export type PolicyCode = typeof policyCodes[number]

export const policyModes: Record<PolicyMode, string> = {
  CONDITIONAL: 'Sửa nhanh có điều kiện',
  NORMAL_ONLY: 'Theo kế hoạch',
  OBSERVE: 'Theo dõi',
}

export const possibleModes = (code: PolicyCode): PolicyMode[] => {
  if (code === 'REPAIR_PATCH') return ['OBSERVE']
  if (code === 'ALLIGATOR_CRACK' || code === 'OBLIQUE_CRACK') return ['NORMAL_ONLY']
  return ['CONDITIONAL', 'NORMAL_ONLY', 'OBSERVE']
}

export const potholeLimits = [
  ['maxLengthMm', 'Chiều dài tối đa (mm)'],
  ['maxWidthMm', 'Chiều rộng tối đa (mm)'],
  ['maxDepthMm', 'Chiều sâu tối đa (mm)'],
  ['maxVolumeM3', 'Thể tích tối đa (m³)'],
] as const

type PolicyTextField = typeof potholeLimits[number][0] | 'maxOpeningMmExclusive' | 'checkIds' | 'methodRef'
type RuleForm = { code: PolicyCode; mode: PolicyMode | '' } & Record<PolicyTextField, string>
export type PolicyForm = { baseRevisionId: string | null; rules: RuleForm[]; methods: PolicyMethod[]; validUntil: string }
type PolicyContent = Omit<PolicyDraftInput, 'baseRevisionId'>

export function initializePolicy(baseRevisionId: string | null, source?: PolicyContent | null): PolicyForm {
  return {
    baseRevisionId,
    validUntil: source?.validUntil ?? '',
    methods: source?.methods ?? [],
    rules: policyCodes.map(code => {
      const saved = source?.rules.find(rule => rule.code === code)
      const allowed = possibleModes(code)
      return {
        code,
        mode: saved?.mode ?? (allowed.length === 1 ? allowed[0] : ''),
        maxOpeningMmExclusive: saved?.maxOpeningMmExclusive ?? '',
        maxLengthMm: String(saved?.maxLengthMm ?? ''),
        maxWidthMm: String(saved?.maxWidthMm ?? ''),
        maxDepthMm: String(saved?.maxDepthMm ?? ''),
        maxVolumeM3: saved?.maxVolumeM3 ?? '',
        checkIds: saved?.checkIds?.join('\n') ?? '',
        methodRef: saved?.methodRef ?? '',
      }
    }),
  }
}

export function matchesPolicyCatalog(catalog: { code: string }[]) {
  const codes = new Set(catalog.map(item => item.code))
  return catalog.length === policyCodes.length && policyCodes.every(code => codes.has(code))
}

function positiveDecimal(input: string, scale: number) {
  const value = input.trim().replace(',', '.')
  const [whole, fraction = ''] = value.split('.')
  const significantDigits = whole.replace(/^0+/, '').length + fraction.length
  return /^\d+(?:\.\d+)?$/.test(value) && /[1-9]/.test(value) && fraction.length <= scale && significantDigits <= 28 ? value : null
}

function positiveMillimeters(input: string) {
  const value = Number(input)
  return /^\d+$/.test(input.trim()) && value > 0 && value <= 2147483647 ? value : null
}

export function policyDraftBody(form: PolicyForm, labels: Map<string, string>) {
  const error = (message: string) => ({ message, body: null })
  const methods = form.methods.map(method => ({ ref: method.ref.trim(), text: method.text.trim() }))
  const refs = new Set(methods.map(method => method.ref))
  if (refs.size !== methods.length || methods.some(method => !method.ref || !method.text)) {
    return error('Mỗi phương pháp cần mã riêng và nội dung thực hiện.')
  }

  const rules: PolicyDraftInput['rules'] = []
  for (const rule of form.rules) {
    const { code, mode } = rule
    const name = labels.get(code) ?? code
    if (!mode || !possibleModes(code).includes(mode)) return error(name + ' cần chọn cách xử lý.')
    if (mode !== 'CONDITIONAL') {
      rules.push({ code, mode })
      continue
    }

    const checkIds = rule.checkIds.split(/\r?\n/).map(id => id.trim()).filter(Boolean)
    if (!checkIds.includes('SAFE') || new Set(checkIds).size !== checkIds.length) {
      return error(name + ' cần danh sách kiểm tra có SAFE và mỗi mã chỉ xuất hiện một lần.')
    }
    const methodRef = rule.methodRef.trim()
    if (!refs.has(methodRef)) return error(name + ' cần một mã phương pháp đã khai báo.')
    const base = { code, mode, methodRef, checkIds }
    if (code === 'POTHOLE') {
      const maxLengthMm = positiveMillimeters(rule.maxLengthMm)
      const maxWidthMm = positiveMillimeters(rule.maxWidthMm)
      const maxDepthMm = positiveMillimeters(rule.maxDepthMm)
      const maxVolumeM3 = positiveDecimal(rule.maxVolumeM3, 9)
      if (!maxLengthMm || !maxWidthMm || !maxDepthMm || !maxVolumeM3) {
        return error(name + ' cần ba kích thước nguyên dương và thể tích tối đa dương (tối đa 9 chữ số thập phân).')
      }
      rules.push({ ...base, maxLengthMm, maxWidthMm, maxDepthMm, maxVolumeM3 })
    } else {
      const maxOpeningMmExclusive = positiveDecimal(rule.maxOpeningMmExclusive, 28)
      if (!maxOpeningMmExclusive) return error(name + ' cần ngưỡng độ mở dương hợp lệ.')
      rules.push({ ...base, maxOpeningMmExclusive })
    }
  }

  const validUntil = form.validUntil.trim() || null
  if (validUntil && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,7})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(validUntil)
    || !Number.isFinite(parseFieldDueAt(validUntil)))) {
    return error('Nhập hạn hiệu lực có múi giờ, ví dụ 2027-12-31T17:00+07:00.')
  }
  if (validUntil && parseFieldDueAt(validUntil) <= Date.now()) return error('Hạn hiệu lực phải ở trong tương lai.')
  return { body: { baseRevisionId: form.baseRevisionId, rules, methods, validUntil }, message: '' }
}
