import { useState, useEffect } from 'react'
import { RoleCode } from '../../../types/enums'
import { defectTypeCatalog, DefectTypeOption } from '../../../api/services/defectTypeCatalog'
import { useLegalHoldState } from './useLegalHoldState'
import { useToastStore } from '../../../store/toastStore'

export const DEFECT_CATALOG_READONLY = 'Máy chủ chỉ cho đọc danh mục'
export const DEFECT_CATALOG_PM_ONLY = 'Máy chủ chỉ cho PM đọc danh mục loại lỗi'
export const EXPORT_LABELS_UNAVAILABLE = 'Máy chủ chưa có API xuất nhãn huấn luyện'
export const FAST_TRACK_UNAVAILABLE = 'Máy chủ chưa có API bật/tắt Fast Track theo mô hình'

function apiErrorText(e: any): string {
  const r = e?.response
  if (r) return `HTTP ${r.status} · ${r.data?.code || r.data?.title || 'Lỗi máy chủ'}`
  return e?.message || 'Không đọc được danh mục loại lỗi.'
}

export function useSystemControlState(
  currentUser: { id?: string; full_name?: string; role?: RoleCode } | null,
  isSupervisor: boolean,
  activeTab: 'retention-legal-hold' | 'defect-catalog',
) {
  const isPM = currentUser?.role === RoleCode.PROJECT_MANAGER
  const [defectCatalog, setDefectCatalog] = useState<DefectTypeOption[]>([])
  const [defectCatalogLoading, setDefectCatalogLoading] = useState(false)
  const [catalogRevision, setCatalogRevision] = useState(0)
  const [defectCatalogError, setDefectCatalogError] = useState<string | null>(null)

  useEffect(() => {
    if (!isPM || activeTab !== 'defect-catalog') {
      setDefectCatalog([])
      setDefectCatalogLoading(false)
      setDefectCatalogError(null)
      return
    }
    const ctrl = new AbortController()
    setDefectCatalogLoading(true)
    setDefectCatalogError(null)
    defectTypeCatalog
      .read(ctrl.signal)
      .then((rows) => { if (!ctrl.signal.aborted) setDefectCatalog(rows) })
      .catch((e) => {
        if (ctrl.signal.aborted) return
        setDefectCatalog([])
        setDefectCatalogError(apiErrorText(e))
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setDefectCatalogLoading(false)
      })
    return () => ctrl.abort()
  }, [isPM, activeTab, currentUser?.id, catalogRevision])

  const show = useToastStore(state => state.show)
  const triggerNotice = (msg: string) => {
    show('success', msg, 'amber')
  }

  const legalHold = useLegalHoldState(currentUser, isSupervisor, triggerNotice)

  return {
    isPM,
    defectCatalog,
    defectCatalogLoading,
    defectCatalogError,
    retryDefectCatalog: () => setCatalogRevision(revision => revision + 1),
    triggerNotice,
    ...legalHold
  }
}
