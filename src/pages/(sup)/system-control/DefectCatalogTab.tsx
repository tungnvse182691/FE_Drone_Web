import React from 'react'
import { Plus, Edit2 } from 'lucide-react'
import { DefectTypeOption } from '../../../api/services/defectTypeCatalog'
import { DEFECT_CATALOG_READONLY } from './useSystemControlState'
import { DefectTypeAdminPanel, localizeDefectType } from './DefectTypeAdminPanel'
import { RgSwitch } from '../../../components/ui/FormControls'

export interface DefectCatalogTabProps {
  defectCatalog: DefectTypeOption[]
  loading: boolean
  error: string | null
  isPM: boolean
}

export const DefectCatalogTab: React.FC<DefectCatalogTabProps> = ({
  defectCatalog,
  loading,
  error,
  isPM
}) => {
  return (
    <div className="rg-holo-card p-5 flex flex-col gap-4">
      {/* Action Bar trên cùng */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[var(--border-subtle)] gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              Danh mục loại hư hỏng mặt đường
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-muted)] text-[var(--text-secondary)] text-[11px] font-semibold border border-[var(--border)]">
              Mã kỹ thuật cố định
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Danh mục các loại hư hỏng mặt đường dùng thống nhất trong khảo sát Drone, tiếp nhận phản ánh, đo đạc và sửa chữa.
          </p>
        </div>

        {isPM && (
          <button
            type="button"
            disabled
            className="px-3.5 py-2 text-xs font-bold text-[var(--foreground)] bg-[var(--accent-soft)] border border-[var(--accent-border)] rounded-xl transition flex items-center gap-1.5 cursor-not-allowed opacity-50 shrink-0 self-start sm:self-auto"
            title={DEFECT_CATALOG_READONLY}
          >
            <Plus className="w-4 h-4" />
            <span>Thêm loại hư hỏng</span>
          </button>
        )}
      </div>

      {isPM && <p className="text-xs text-[var(--text-secondary)]">{DEFECT_CATALOG_READONLY}.</p>}

      {!isPM && <DefectTypeAdminPanel />}
      {isPM && loading && (
        <div className="p-4 text-center text-xs text-[var(--text-muted)]">Đang tải danh mục loại hư hỏng từ máy chủ...</div>
      )}
      {isPM && error && (
        <div className="p-3 rounded-lg bg-rose-500/12 border border-rose-500/30 text-[var(--danger)] text-xs">{error}</div>
      )}
      {isPM && !loading && !error && defectCatalog.length === 0 && (
        <div className="p-4 text-center text-xs text-[var(--text-muted)] bg-[var(--surface-muted)] rounded-xl border border-dashed border-[var(--border)]">
          Chưa có loại hư hỏng nào trong danh mục.
        </div>
      )}

      {isPM && (
        <div className="space-y-3">
          {defectCatalog.map((item) => {
            const loc = localizeDefectType(item.code, item.name)
            return (
              <div
                key={item.code}
                className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border transition-colors gap-3 bg-[var(--surface-muted)]/70 border-[var(--border)] hover:bg-[var(--surface-muted)]"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[var(--foreground)]">
                      {loc.name}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)] bg-[var(--surface-raised)] px-2 py-0.5 rounded border border-[var(--border)]">
                      {item.code}
                    </span>
                  </div>
                  {loc.description && (
                    <p className="text-xs text-[var(--text-secondary)]">{loc.description}</p>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border)]">
                  <button
                    type="button"
                    disabled
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)] text-xs font-semibold flex items-center gap-1 transition cursor-not-allowed opacity-50"
                    title={DEFECT_CATALOG_READONLY}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Sửa</span>
                  </button>

                  <div className="flex items-center gap-2" title={DEFECT_CATALOG_READONLY}>
                    <span className="text-xs font-semibold text-[var(--text-muted)]">Chỉ đọc</span>
                    <RgSwitch disabled checked={true} aria-label={`Trạng thái ${item.code}`} />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
