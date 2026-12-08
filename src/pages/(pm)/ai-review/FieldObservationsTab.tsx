import React, { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgSelect } from '../../../components/ui/FormControls'
import { EmptyState, ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { useAuthStore } from '../../../store/authStore'
import {
  FIELD_OBSERVATION_SEVERITY_LABEL,
  FIELD_OBSERVATION_STATE_LABEL,
  fieldObservationErrorText,
  fieldObservationService,
  formatObservationReasonCode,
  type FieldObservationListItemDto,
  type FieldObservationState,
} from '../../../api/services/fieldObservationService'
import { FieldObservationDetail } from './FieldObservationDetail'
import { drawerDefectType } from './drawerPresentation'

export interface FieldObservationsTabProps {
  projects: Array<{ id: string; code: string; name: string }>
  initialProjectId?: string
  initialObservationId?: string
  onSelectObservationUrl?: (projectId: string, observationId: string) => void
}

export const FieldObservationsTab: React.FC<FieldObservationsTabProps> = ({
  projects,
  initialProjectId = '',
  initialObservationId = '',
  onSelectObservationUrl,
}) => {
  const epoch = useAuthStore(s => s.authEpoch)
  const user = useAuthStore(s => s.user)

  const [selectedProjectId, setSelectedProjectId] = useState(
    initialProjectId || projects[0]?.id || '',
  )
  const [stateFilter, setStateFilter] = useState<FieldObservationState | 'ALL'>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [afterId, setAfterId] = useState<string | null>(null)
  const [accumulated, setAccumulated] = useState<FieldObservationListItemDto[]>([])
  const [selectedObservationId, setSelectedObservationId] = useState(initialObservationId)

  useEffect(() => {
    if (initialProjectId && initialProjectId !== selectedProjectId) {
      setSelectedProjectId(initialProjectId)
    } else if (!selectedProjectId && projects[0]?.id) {
      setSelectedProjectId(projects[0].id)
    }
  }, [initialProjectId, projects, selectedProjectId])

  useEffect(() => {
    if (initialObservationId) {
      setSelectedObservationId(initialObservationId)
    }
  }, [initialObservationId])

  const scopeKey = `${epoch}:${user?.id}:${user?.role}:${selectedProjectId}:${stateFilter}`
  useEffect(() => {
    setAfterId(null)
    setAccumulated([])
  }, [scopeKey])

  const listQuery = useQuery({
    queryKey: ['field-observations-list', epoch, user?.id, user?.role, selectedProjectId, stateFilter, afterId],
    queryFn: ({ signal }) =>
      fieldObservationService.list(selectedProjectId, { state: stateFilter, limit: 50, afterId }, signal),
    enabled: !!selectedProjectId,
    staleTime: 0,
    retry: false,
  })

  useEffect(() => {
    if (!listQuery.data) return
    if (!afterId) {
      setAccumulated(listQuery.data.items)
    } else {
      setAccumulated(prev => {
        const seen = new Set(prev.map(i => i.id))
        const next = [...prev]
        for (const item of listQuery.data!.items) {
          if (!seen.has(item.id)) next.push(item)
        }
        return next
      })
    }
  }, [listQuery.data, afterId])

  if (selectedObservationId && selectedProjectId) {
    return (
      <FieldObservationDetail
        key={JSON.stringify([epoch, user?.id, user?.role, selectedProjectId, selectedObservationId])}
        projectId={selectedProjectId}
        observationId={selectedObservationId}
        onBack={() => {
          setSelectedObservationId('')
          onSelectObservationUrl?.(selectedProjectId, '')
        }}
        onChanged={() => {
          setAfterId(null)
          void listQuery.refetch()
        }}
      />
    )
  }

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const visibleItems = normalizedQuery
    ? accumulated.filter(item => {
        const shortCode = `obs-${item.id.slice(0, 8)}`.toLowerCase()
        const typeLabel = item.defectTypeCode ? drawerDefectType(item.defectTypeCode, item.defectTypeCode).toLowerCase() : ''
        return (
          shortCode.includes(normalizedQuery) ||
          item.id.toLowerCase().includes(normalizedQuery) ||
          (item.taskId || '').toLowerCase().includes(normalizedQuery) ||
          (item.defectTypeCode || '').toLowerCase().includes(normalizedQuery) ||
          typeLabel.includes(normalizedQuery) ||
          (item.description || '').toLowerCase().includes(normalizedQuery)
        )
      })
    : accumulated

  return (
    <section data-testid="field-observations-tab" className="space-y-4">
      <div className="rg-holo-surface rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-3 items-end">
        <RgSelect
          label="Dự án bảo hành"
          aria-label="Dự án bảo hành lỗi phát sinh"
          placeholder={projects.length ? 'Chọn dự án...' : 'Chưa có dự án'}
          value={selectedProjectId}
          disabled={projects.length === 0}
          onValueChange={val => {
            setSelectedProjectId(val)
            setSelectedObservationId('')
            onSelectObservationUrl?.(val, '')
          }}
          options={projects.map(p => ({
            value: p.id,
            label: p.name?.trim() || p.code || 'Dự án chưa có tên',
          }))}
        />
        <RgSelect
          label="Trạng thái hồ sơ phát sinh"
          value={stateFilter}
          onValueChange={val => setStateFilter(val as FieldObservationState | 'ALL')}
          options={[
            { value: 'ALL', label: 'Tất cả trạng thái' },
            { value: 'PENDING_PM', label: 'Chờ PM xem xét' },
            { value: 'SUPPLEMENT_REQUIRED', label: 'Cần đội hiện trường bổ sung' },
            { value: 'FAST_TRACK_READY', label: 'Đạt chuẩn Fast Track' },
            { value: 'KEEP_NEW', label: 'Đã tạo khiếm khuyết mới' },
            { value: 'LINK_EXISTING', label: 'Đã liên kết khiếm khuyết' },
            { value: 'REJECTED', label: 'Đã từ chối' },
          ]}
        />
        <label className="block space-y-1 text-xs">
          <span className="font-semibold text-[var(--foreground)]">Tìm kiếm hồ sơ phát sinh</span>
          <input
            type="text"
            data-testid="field-observation-search"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Mã OBS-, UUID, loại lỗi, mô tả..."
            className="rg-field w-full h-9 text-xs"
          />
        </label>
        <ArcButton
          type="button"
          size="sm"
          variant="secondary"
          disabled={!selectedProjectId || listQuery.isFetching}
          onClick={() => {
            setAfterId(null)
            void listQuery.refetch()
          }}
        >
          Tải lại
        </ArcButton>
      </div>

      {!selectedProjectId && (
        <EmptyState
          title="Chưa chọn dự án"
          description="Chọn một dự án bảo hành để xem các hồ sơ lỗi phát sinh hiện trường do Crew ghi nhận."
          icon="folder_open"
        />
      )}

      {selectedProjectId && listQuery.isPending && accumulated.length === 0 && (
        <SkeletonLayout variant="table" />
      )}

      {selectedProjectId && listQuery.isError && (
        <ErrorState
          title="Không tải được danh sách lỗi phát sinh hiện trường"
          message={fieldObservationErrorText(listQuery.error)}
          onRetry={() => void listQuery.refetch()}
        />
      )}

      {selectedProjectId && !listQuery.isPending && !listQuery.isError && accumulated.length === 0 && (
        <EmptyState
          title="Chưa có hồ sơ lỗi phát sinh hiện trường"
          description="Dự án này hiện chưa có lỗi phát sinh nào từ đội thi công / đo đạc trong bộ lọc đang chọn."
          icon="fact_check"
        />
      )}

      {accumulated.length > 0 && visibleItems.length === 0 && (
        <EmptyState
          title="Không tìm thấy hồ sơ phát sinh khớp từ khóa"
          description="Thử tìm theo mã OBS-XXXXXXXX, UUID đầy đủ, loại khiếm khuyết hoặc từ khóa mô tả."
          icon="search_off"
        />
      )}

      {visibleItems.length > 0 && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleItems.map(item => (
              <article
                key={item.id}
                data-testid="field-observation-card"
                className="rg-holo-card rounded-2xl p-4 flex flex-col justify-between gap-3 text-xs"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[var(--foreground)]">
                      OBS-{item.id.slice(0, 8).toUpperCase()}
                    </span>
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--foreground)]">
                      {FIELD_OBSERVATION_STATE_LABEL[item.state] || item.state}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {item.defectTypeCode ? drawerDefectType(item.defectTypeCode, item.defectTypeCode) : 'Chưa phân loại'}
                    {item.severity ? ` · ${FIELD_OBSERVATION_SEVERITY_LABEL[item.severity] || `Mức ${item.severity}`}` : ''}
                  </p>
                  <p className="text-xs text-[var(--foreground)] line-clamp-2 break-words">
                    {item.description?.trim() || 'Chưa có mô tả chi tiết.'}
                  </p>
                  {item.reasonCodes && item.reasonCodes.length > 0 && (
                    <p
                      className="text-[10.5px] text-amber-700 dark:text-amber-300 line-clamp-2"
                      title={item.reasonCodes.map(formatObservationReasonCode).join(' · ')}
                    >
                      Lý do chuyển xử lý: {item.reasonCodes.map(formatObservationReasonCode).join(' · ')}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                  <span className="font-mono text-[10.5px] text-[var(--text-muted)] truncate" title={item.crewId || undefined}>
                    Tổ đội: {item.crewId ? `#${item.crewId.slice(0, 8).toUpperCase()}` : '—'}
                  </span>
                  <ArcButton
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setSelectedObservationId(item.id)
                      onSelectObservationUrl?.(selectedProjectId, item.id)
                    }}
                    data-testid="field-observation-open-btn"
                  >
                    Xem chi tiết
                  </ArcButton>
                </div>
              </article>
            ))}
          </div>

          {listQuery.data?.nextAfterId && (
            <div className="flex justify-center">
              <ArcButton
                type="button"
                size="sm"
                variant="secondary"
                disabled={listQuery.isFetching}
                onClick={() => setAfterId(listQuery.data!.nextAfterId)}
              >
                {listQuery.isFetching ? 'Đang tải thêm...' : 'Tải trang tiếp theo'}
              </ArcButton>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
