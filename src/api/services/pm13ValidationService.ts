import { apiClient } from '../client'

export interface ValidationOffsets {
  runOffset: number
  pairOffset: number
}

export interface ValidationCatalogRequest extends ValidationOffsets {
  runSort?: 'datasetAsc' | 'datasetDesc'
  pairSort?: 'sampleAsc' | 'sampleDesc'
}

export interface ValidationRunRow {
  runId: string
  modelVersionId: string
  datasetSplitId: string
  status: string
  measurementType: string
  unit: string
}

export interface ValidationPairRow {
  groundTruthId: string
  derivedMeasurementId: string
  sampleId: string
  roadSectionVersionId: string
  measurementType: string
  unit: string
  derivedUnit: string
}

export interface ValidationCatalogPage {
  runs: ValidationRunRow[]
  pairs: ValidationPairRow[]
  nextRunOffset: number | null
  nextPairOffset: number | null
}

export interface ValidationResult {
  id: string
  usedCount: number
  excludedCount: number
  bias: number | null
  mae: number | null
  rmse: number | null
  unit: string
  exclusionReasons: string[]
}

const hasText = (value: unknown) => typeof value === 'string' && value.trim().length > 0
const isCount = (value: number) => Number.isSafeInteger(value) && value >= 0

export const validationPairKey = (pair: ValidationPairRow) => pair.groundTruthId + '/' + pair.derivedMeasurementId

export function nextValidationOffsets(
  current: ValidationCatalogRequest,
  block: 'runs' | 'pairs',
  next: number | null,
): ValidationCatalogRequest | null {
  if (next === null) return null
  return block === 'runs' ? { ...current, runOffset: next } : { ...current, pairOffset: next }
}

export const pm13ValidationService = {
  async list(projectId: string, request: ValidationCatalogRequest, signal?: AbortSignal, limit = 25) {
    const { runOffset, pairOffset } = request
    const maxOffset = 2_147_483_647 - limit
    if (!Number.isInteger(limit) || limit < 1 || limit > 100 ||
        !isCount(runOffset) || runOffset > maxOffset || !isCount(pairOffset) || pairOffset > maxOffset) {
      throw new Error('Phân trang kiểm định không hợp lệ.')
    }
    const { data } = await apiClient.get<ValidationCatalogPage>(
      '/projects/' + encodeURIComponent(projectId) + '/validation-runs',
      { params: { limit, ...request }, signal },
    )
    const validNext = (next: number | null, offset: number, length: number) =>
      length <= limit && (next === null || (length === limit && next === offset + limit))
    if (!Array.isArray(data?.runs) || !Array.isArray(data.pairs) ||
        !validNext(data.nextRunOffset, runOffset, data.runs.length) ||
        !validNext(data.nextPairOffset, pairOffset, data.pairs.length) ||
        data.runs.some(row => !row || ![row.runId, row.modelVersionId, row.datasetSplitId,
          row.status, row.measurementType, row.unit].every(hasText)) ||
        data.pairs.some(row => !row || ![row.groundTruthId, row.derivedMeasurementId, row.sampleId,
          row.roadSectionVersionId, row.measurementType, row.unit, row.derivedUnit].every(hasText))) {
      throw new Error('Máy chủ trả sai cấu trúc danh sách kiểm định.')
    }
    return data
  },

  async detail(runId: string, signal?: AbortSignal) {
    const { data } = await apiClient.get<ValidationResult>(
      '/validation-runs/' + encodeURIComponent(runId), { signal },
    )
    if (data?.id !== runId || !isCount(data.usedCount) || !isCount(data.excludedCount) ||
        !hasText(data.unit) || !Array.isArray(data.exclusionReasons) ||
        !data.exclusionReasons.every(reason => typeof reason === 'string') ||
        ![data.bias, data.mae, data.rmse].every(value => value === null || Number.isFinite(value))) {
      throw new Error('Kết quả trả về không khớp đợt kiểm định.')
    }
    return data
  },
}
