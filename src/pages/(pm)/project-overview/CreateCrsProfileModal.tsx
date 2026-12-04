import React, { useEffect, useRef, useState } from 'react'
import { Globe } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { parseRoadGuardDraftJson } from '../alignment/roadGuardDraftImportHelpers'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { crsProfileCommands } from '../../../api/services/crsProfileCommands'
import type { CrsProfileInput, CrsProfileView } from '../../../api/services/alignmentService'

const textFields = [
  ['code', 'Mã hồ sơ'],
  ['sourceSrid', 'SRID nguồn'],
  ['datum', 'Datum'],
  ['projection', 'Phép chiếu'],
  ['metresPerUnit', 'Mét trên mỗi đơn vị'],
  ['sourceReference', 'Nguồn tham chiếu'],
  ['sourceChecksum', 'Checksum nguồn'],
  ['sourcedToleranceMeters', 'Dung sai theo nguồn (m)'],
  ['toleranceSource', 'Nguồn dung sai'],
] as const

const jsonFields = [
  ['operation', 'Phép biến đổi (JSON theo hồ sơ)'],
  ['independentControls', 'Điểm kiểm tra độc lập (JSON theo hồ sơ)'],
  ['ellipsoid', 'Ellipsoid (JSON theo hồ sơ)'],
  ['projectionDefinition', 'Định nghĩa phép chiếu (JSON theo hồ sơ)'],
] as const

type Form = Record<string, string>

export function crsProfileInput(form: Form): CrsProfileInput {
  for (const key of [
    'code',
    'sourceSrid',
    'datum',
    'projection',
    'axisOrder',
    'metresPerUnit',
    'sourceReference',
    'sourceChecksum',
  ]) {
    if (!form[key]?.trim()) throw new Error(`${key}: trường bắt buộc cho hồ sơ CANDIDATE.`)
  }
  const sourceSrid = Number(form.sourceSrid)
  const metresPerUnit = Number(form.metresPerUnit)
  if (!Number.isInteger(sourceSrid) || sourceSrid < 0 || !Number.isFinite(metresPerUnit) || metresPerUnit <= 0) {
    throw new Error('SRID phải là số nguyên không âm; mét trên mỗi đơn vị phải là số hữu hạn lớn hơn 0.')
  }
  const body: CrsProfileInput = { sourceSrid, metresPerUnit }
  for (const [key] of textFields) {
    if (key !== 'sourceSrid' && key !== 'metresPerUnit' && form[key]?.length) {
      if (key === 'sourcedToleranceMeters') {
        const v = Number(form[key])
        if (!Number.isFinite(v) || !form[key].trim()) {
          throw new Error('Dung sai phải là số từ tài liệu kỹ thuật.')
        }
        body.sourcedToleranceMeters = v
      } else {
        Object.assign(body, { [key]: form[key] })
      }
    }
  }
  if (form.axisOrder) body.axisOrder = form.axisOrder as 'EN' | 'NE'
  if (form.sampleOnly) body.sampleOnly = form.sampleOnly === 'true'
  for (const [key, label] of jsonFields) {
    if (form[key]?.trim()) {
      let value: unknown
      try {
        value = JSON.parse(form[key])
      } catch {
        throw new Error(`${label}: JSON không hợp lệ.`)
      }
      if (key === 'independentControls' ? !Array.isArray(value) : !value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`${label}: sai kiểu dữ liệu theo contract.`)
      }
      Object.assign(body, { [key]: value })
    }
  }
  return body
}

export function CreateCrsProfileModal({
  projectId,
  onClose,
  onCreated,
}: {
  projectId: string
  onClose: () => void
  onCreated: (items: CrsProfileView[], profile: CrsProfileView) => void
}) {
  const { user, authEpoch } = useAuthStore()
  const scope = `${authEpoch}:${user?.id}:${projectId}`
  const latest = useRef(scope)
  latest.current = scope

  const [form, setForm] = useState<Form>(() => {
    try {
      const held = crsProfileCommands.pending(projectId)
      return held
        ? Object.fromEntries(
            Object.entries(held.body).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v)]),
          )
        : {}
    } catch {
      return {}
    }
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fileName, setFileName] = useState('')
  const fileAttempt = useRef(0)
  useEffect(() => () => { fileAttempt.current++ }, [scope])

  let held: ReturnType<typeof crsProfileCommands.pending> = null
  let journalError = ''
  try {
    held = crsProfileCommands.pending(projectId)
  } catch (e) {
    journalError = (e as Error).message
  }

  if (user?.role !== RoleCode.PROJECT_MANAGER) return null

  const change = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }))

  const readDraftFile = async (file: File) => {
    const attempt = ++fileAttempt.current
    const started = scope
    setError('')
    setFileName(file.name)
    try {
      const bytes = await file.arrayBuffer()
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
        .map((x) => x.toString(16).padStart(2, '0'))
        .join('')
      const text = new TextDecoder().decode(bytes)
      const raw = JSON.parse(text)
      if (raw.sourceCrs == null) throw new Error('File thiếu sourceCrs hợp lệ.')
      const parsed = parseRoadGuardDraftJson(text)
      const srid = parsed.sourceCrs
      if (!Number.isInteger(srid) || srid < 0) throw new Error('File thiếu sourceCrs hợp lệ.')
      const epsg =
        srid === 32648
          ? {
              datum: 'World Geodetic System 1984 ensemble',
              projection: 'Transverse Mercator',
              axisOrder: 'EN',
              metresPerUnit: '1',
            }
          : null
      if (attempt !== fileAttempt.current || latest.current !== started) return
      setForm((old) => ({
        ...old,
        sourceSrid: String(srid),
        sourceReference: `${file.name} · EPSG:${srid}`,
        sourceChecksum: hash,
        datum: '',
        projection: '',
        axisOrder: '',
        metresPerUnit: '',
        ...(epsg || {}),
      }))
      if (!epsg) {
        setError(
          `Chưa có định nghĩa EPSG:${srid} trong FE; cần bổ sung datum, projection, axisOrder và metresPerUnit từ hồ sơ CRS.`,
        )
      }
    } catch (e) {
      if (attempt === fileAttempt.current && latest.current === started) {
        setError(e instanceof Error ? e.message : 'Không đọc được draft.json.')
      }
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy || journalError) return
    const started = scope
    setBusy(true)
    setError('')
    try {
      const result = await crsProfileCommands.run(projectId, held ? undefined : crsProfileInput(form))
      if (latest.current === started) onCreated(result.items, result.profile)
    } catch (e: unknown) {
      const err = e as { response?: { status?: number; data?: { code?: string } }; message?: string }
      if (latest.current === started) {
        const status = err?.response?.status
        const code = err?.response?.data?.code
        setError(
          status
            ? `Không tạo/đọc được hồ sơ: HTTP ${status} ${code || ''}. Nội dung đã nhập được giữ.`
            : err?.message || 'Chưa rõ kết quả, giữ nguyên yêu cầu để đối chiếu.',
        )
      }
    } finally {
      if (latest.current === started) setBusy(false)
    }
  }

  return (
    <PageModalSlot
      isOpen
      onClose={busy ? () => {} : onClose}
      breadcrumbs={[
        { label: 'Tổng quan dự án', onClick: busy ? undefined : onClose },
        { label: 'Tạo hồ sơ hệ quy chiếu' },
      ]}
      title="Tạo hồ sơ hệ quy chiếu (CRS)"
      subtitle="Khai báo theo tài liệu kỹ thuật và nguồn gốc hồ sơ."
      backLabel="Quay lại"
    >
      <form onSubmit={submit} className="max-w-3xl rg-holo-card p-6 space-y-4 text-xs">
        <p className="text-[var(--rg-text-secondary)]">
          Mã CRS dự án không thay thế định nghĩa hoặc chứng nhận OFFICIAL; trạng thái do máy chủ trả về.
        </p>

        <label className="block text-[var(--rg-text-secondary)] space-y-1.5">
          <span className="font-semibold">Chọn file draft.json</span>
          <input
            aria-label="Chọn file draft.json"
            type="file"
            accept=".json,application/json"
            disabled={busy || !!held || !!journalError}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void readDraftFile(file)
            }}
            className="rg-field block w-full text-xs"
          />
          {fileName && <span className="text-[var(--rg-text-muted)] block">Nguồn: {fileName}</span>}
        </label>

        {(error || journalError) && <ErrorState title="Lỗi hồ sơ CRS" message={error || journalError} />}
        {held && (
          <p role="status" className="text-amber-500 font-medium">
            {held.received
              ? 'Đã nhận phản hồi tạo. Chỉ đọc lại danh sách và chi tiết.'
              : 'Yêu cầu chưa rõ kết quả. Giữ nguyên nội dung và khóa yêu cầu khi thử lại.'}
          </p>
        )}

        <fieldset disabled={busy || !!held || !!journalError} className="grid sm:grid-cols-2 gap-3">
          {textFields
            .filter(([key]) => !['sourcedToleranceMeters', 'toleranceSource'].includes(key))
            .map(([key, label]) => (
              <label key={key} className="min-w-0 text-[var(--rg-text-secondary)] space-y-1">
                <span>
                  {label}
                  {['code', 'sourceSrid', 'datum', 'projection', 'axisOrder', 'metresPerUnit', 'sourceReference', 'sourceChecksum'].includes(key) && (
                    <span className="text-rose-500"> *</span>
                  )}
                </span>
                <input
                  aria-label={label}
                  value={form[key] || ''}
                  maxLength={key === 'code' ? 80 : undefined}
                  onChange={(e) => change(key, e.target.value)}
                  className="rg-field w-full"
                />
              </label>
            ))}

          <label className="text-[var(--rg-text-secondary)] space-y-1">
            <span>
              Thứ tự trục <span className="text-rose-500">*</span>
            </span>
            <select
              aria-label="Thứ tự trục"
              value={form.axisOrder || ''}
              onChange={(e) => change('axisOrder', e.target.value)}
              className="rg-field w-full"
            >
              <option value="">Chưa khai báo</option>
              <option value="EN">EN</option>
              <option value="NE">NE</option>
            </select>
          </label>

          <label className="text-[var(--rg-text-secondary)] space-y-1">
            <span>Hồ sơ chỉ dùng mẫu</span>
            <select
              aria-label="Hồ sơ chỉ dùng mẫu"
              value={form.sampleOnly || ''}
              onChange={(e) => change('sampleOnly', e.target.value)}
              className="rg-field w-full"
            >
              <option value="">Chưa khai báo</option>
              <option value="true">Có</option>
              <option value="false">Không</option>
            </select>
          </label>

          <details className="sm:col-span-2 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] p-3">
            <summary className="cursor-pointer font-semibold text-[var(--rg-text)]">
              Nâng cao (tùy chọn theo hồ sơ nguồn)
            </summary>
            <div className="grid gap-3 mt-3">
              {textFields
                .filter(([key]) => ['sourcedToleranceMeters', 'toleranceSource'].includes(key))
                .map(([key, label]) => (
                  <label key={key} className="space-y-1 text-[var(--rg-text-secondary)]">
                    <span>{label}</span>
                    <input
                      aria-label={label}
                      value={form[key] || ''}
                      onChange={(e) => change(key, e.target.value)}
                      className="rg-field w-full"
                    />
                  </label>
                ))}
              {jsonFields.map(([key, label]) => (
                <label key={key} className="min-w-0 space-y-1 text-[var(--rg-text-secondary)]">
                  <span>{label}</span>
                  <textarea
                    aria-label={label}
                    value={form[key] || ''}
                    onChange={(e) => change(key, e.target.value)}
                    rows={3}
                    className="rg-field w-full font-mono"
                  />
                </label>
              ))}
            </div>
          </details>
        </fieldset>

        <footer className="border-t border-[var(--rg-border)] pt-4 flex justify-end gap-2.5">
          <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton type="submit" variant="primary" size="sm" loading={busy} disabled={busy || !!journalError}>
            <Globe className="w-3.5 h-3.5" />
            <span>
              {held?.received
                ? 'Đọc lại danh sách và chi tiết'
                : held
                ? 'Thử lại cùng yêu cầu'
                : 'Tạo hồ sơ CRS'}
            </span>
          </ArcButton>
        </footer>
      </form>
    </PageModalSlot>
  )
}
