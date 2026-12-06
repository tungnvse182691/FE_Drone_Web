import React, { useEffect, useState } from 'react'
import { Globe, Plus, RefreshCw, SlidersHorizontal } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { alignmentService, type CrsProfileView } from '../../../api/services/alignmentService'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { CreateCrsProfileModal } from './CreateCrsProfileModal'

export const ProjectCrsProfileCard: React.FC<{ projectId: string }> = ({ projectId }) => {
  const epoch = useAuthStore((state) => state.authEpoch)
  const role = useAuthStore((state) => state.user?.role)
  const [profiles, setProfiles] = useState<CrsProfileView[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [open, setOpen] = useState(false)
  const scope = `${epoch}:${projectId}`
  const [permission, setPermission] = useState('')
  const [permissionError, setPermissionError] = useState('')
  const [createScope, setCreateScope] = useState('')
  const [message, setMessage] = useState('')
  const [listScope, setListScope] = useState('')
  const [detail, setDetail] = useState<{
    scope: string
    id: string
    profile?: CrsProfileView
    error?: string
  } | null>(null)

  useEffect(() => {
    let active = true
    setPermission('')
    setPermissionError('')
    setCreateScope('')
    setMessage('')
    if (role === RoleCode.PROJECT_MANAGER && projectId) {
      alignmentService
        .readProjectContext(projectId)
        .then((context) => {
          if (
            active &&
            context.projectId === projectId &&
            (context as { accessRole?: string }).accessRole === 'PM'
          ) {
            setPermission(scope)
          }
        })
        .catch(() => {
          if (active) {
            setPermissionError('Không kiểm tra được quyền tạo hồ sơ CRS. Hãy tải lại hồ sơ hệ quy chiếu.')
          }
        })
    }
    return () => {
      active = false
    }
  }, [scope, role, reload])

  useEffect(() => {
    let active = true
    setProfiles([])
    setListScope('')
    setSelectedId('')
    setError('')
    setOpen(false)
    setLoading(true)
    alignmentService
      .fetchCrsProfiles(projectId)
      .then((items) => {
        if (active) {
          setProfiles(items)
          setListScope(scope)
        }
      })
      .catch(() => {
        if (active) setError('Không thể tải hồ sơ hệ quy chiếu. Vui lòng thử lại.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [projectId, epoch, reload])

  const selected =
    listScope === scope && !loading && !error
      ? profiles.find((item) => item.id === selectedId && item.projectId === projectId)
      : undefined

  useEffect(() => {
    let active = true
    setDetail(null)
    if (selected) {
      alignmentService
        .readCrsProfile(projectId, selected.id)
        .then((profile) => {
          if (active) setDetail({ scope, id: selected.id, profile })
        })
        .catch(() => {
          if (active) {
            setDetail({
              scope,
              id: selected.id,
              error: 'Không thể tải chi tiết hồ sơ hệ quy chiếu. Vui lòng tải lại.',
            })
          }
        })
    }
    return () => {
      active = false
    }
  }, [scope, selected?.id, reload])

  const currentDetail = detail?.scope === scope && detail.id === selected?.id ? detail : null
  const profile = currentDetail?.profile
  const fields = [
    { label: 'Mã hệ quy chiếu', value: profile?.code },
    { label: 'Hệ tọa độ nguồn', value: profile?.definition?.sourceSrid },
    { label: 'Thứ tự trục', value: profile?.definition?.axisOrder },
    { label: 'Đơn vị quy đổi', value: profile?.definition?.metresPerUnit },
    { label: 'Nguồn tham chiếu', value: profile?.definition?.sourceReference },
    { label: 'Lần sửa đổi', value: profile?.revision },
    { label: 'Trạng thái hồ sơ', value: profile?.status },
    { label: 'Datum', value: profile?.definition?.datum },
    { label: 'Phép chiếu', value: profile?.definition?.projection },
    { label: 'Checksum nguồn', value: profile?.definition?.sourceChecksum },
    { label: 'Dung sai theo nguồn (m)', value: profile?.definition?.sourcedToleranceMeters },
    { label: 'Nguồn dung sai', value: profile?.definition?.toleranceSource },
    {
      label: 'Dữ liệu mẫu',
      value:
        profile?.definition?.sampleOnly == null
          ? undefined
          : profile.definition.sampleOnly
          ? 'Có'
          : 'Không',
    },
    { label: 'Ngày tạo', value: profile?.createdAt },
  ]

  return (
    <section className="rg-holo-card p-5 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rg-border)] pb-3">
        <h2 className="text-sm font-display font-bold text-[var(--rg-text)] flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#f97316]" />
          <span>Hồ sơ hệ quy chiếu</span>
        </h2>
        <ArcButton
          type="button"
          variant="ghost"
          size="sm"
          loading={loading}
          onClick={() => setReload((value) => value + 1)}
          aria-label="Tải lại hồ sơ hệ quy chiếu"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </ArcButton>
      </header>

      {loading && (
        <p role="status" className="text-xs text-[var(--rg-text-muted)]">
          Đang tải hồ sơ hệ quy chiếu...
        </p>
      )}
      {error && <ErrorState message={error} />}
      {permissionError && <ErrorState message={permissionError} />}

      {role === RoleCode.PROJECT_MANAGER && permission === scope && (
        <ArcButton type="button" variant="secondary" size="sm" onClick={() => setCreateScope(scope)}>
          <Plus className="w-3.5 h-3.5" />
          <span>Tạo hồ sơ CRS</span>
        </ArcButton>
      )}

      {message && (
        <p role="status" className="text-xs text-emerald-500 font-medium">
          {message}
        </p>
      )}

      {createScope === scope && permission === scope && role === RoleCode.PROJECT_MANAGER && (
        <CreateCrsProfileModal
          key={scope}
          projectId={projectId}
          onClose={() => setCreateScope('')}
          onCreated={(items, created) => {
            setProfiles(items)
            setListScope(scope)
            setSelectedId(created.id)
            setLoading(false)
            setError('')
            setCreateScope('')
            setMessage('Đã tạo và đọc lại hồ sơ hệ quy chiếu.')
          }}
        />
      )}

      {selected && !currentDetail && (
        <p role="status" className="text-xs text-[var(--rg-text-muted)]">
          Đang tải chi tiết hồ sơ hệ quy chiếu...
        </p>
      )}
      {currentDetail?.error && <ErrorState message={currentDetail.error} />}
      {!loading && !error && profiles.length === 0 && (
        <p className="text-xs text-[var(--rg-text-muted)]">
          Chưa có hồ sơ hệ quy chiếu trong dự án.
        </p>
      )}

      <label className="block text-xs text-[var(--rg-text-secondary)] space-y-1">
        <span>Hồ sơ dự án</span>
        <select
          aria-label="Hồ sơ hệ quy chiếu dự án"
          value={selectedId}
          disabled={loading || !!error}
          onChange={(event) => setSelectedId(event.target.value)}
          className="rg-field w-full"
        >
          <option value="">Chọn hồ sơ hệ quy chiếu</option>
          {profiles.map((item) => (
            <option key={item.id} value={item.id}>
              {item.code}
            </option>
          ))}
        </select>
      </label>

      {selected && (
        <dl className="space-y-2 p-3.5 bg-[var(--rg-surface-subtle)] rounded-xl border border-[var(--rg-border)] text-xs">
          {fields.map((field) => (
            <div key={field.label} className="flex flex-wrap justify-between gap-2">
              <dt className="text-[var(--rg-text-muted)]">{field.label}</dt>
              <dd className="text-[var(--rg-text)] font-mono break-all">
                {field.value ?? 'Chưa cập nhật'}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <ArcButton
        type="button"
        variant="secondary"
        size="sm"
        disabled={!selected}
        onClick={() => setOpen(true)}
        className="w-full"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span>Quản lý hồ sơ hệ quy chiếu</span>
      </ArcButton>

      <PageModalSlot
        isOpen={open}
        onClose={() => setOpen(false)}
        breadcrumbs={[
          { label: 'Tổng quan dự án', onClick: () => setOpen(false) },
          { label: 'Chi tiết hồ sơ hệ quy chiếu' },
        ]}
        title="Hồ sơ hệ quy chiếu dự án"
        subtitle={profile?.code || 'Thông số CRS chỉ đọc'}
        backLabel="Quay lại"
      >
        <section className="max-w-2xl rg-holo-card p-6 space-y-4">
          <fieldset disabled className="grid sm:grid-cols-2 gap-3">
            {fields.map((field) => (
              <label key={field.label} className="text-xs text-[var(--rg-text-secondary)] space-y-1">
                <span>{field.label}</span>
                <input
                  value={String(field.value ?? '')}
                  readOnly
                  placeholder="Chưa cập nhật"
                  className="rg-field w-full font-mono"
                />
              </label>
            ))}
          </fieldset>
          <p className="text-xs text-[var(--rg-text-muted)]">
            Chỉ đọc hồ sơ đã chọn; không tự gán hệ quy chiếu hoặc chuyển đổi tọa độ đầu vào.
          </p>
          <footer className="border-t border-[var(--rg-border)] pt-3 flex justify-end gap-2">
            <ArcButton type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>
              Đóng
            </ArcButton>
          </footer>
        </section>
      </PageModalSlot>
    </section>
  )
}
