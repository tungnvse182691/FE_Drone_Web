import { useState, useEffect, useRef, useCallback } from 'react'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { supDashboardService, dashboardErrorText, type SupDashboardData } from '../../../api/services/supDashboardService'

/** Dashboard Giám sát: chỉ dữ liệu BE (GET /projects, /projects/overviews, /reports/summary|timeline). Không có API danh mục rủi ro/bản đồ nên không dựng. */
export function useSupDashboardState() {
  const authEpoch = useAuthStore(state => state.authEpoch)
  const prevEpochRef = useRef(authEpoch)
  const [dashboardData, setDashboardData] = useState<SupDashboardData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedProject, setSelectedProject] = useState('ALL')
  const [isRefreshing, setIsRefreshing] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && useAuthStore.getState().authEpoch === authEpoch
    const epochChanged = prevEpochRef.current !== authEpoch
    prevEpochRef.current = authEpoch
    setIsLoading(true)
    if (epochChanged) setDashboardData(null)
    setLoadError(null)
    supDashboardService
      .load(controller.signal, data => { if (current()) setDashboardData(data) })
      .then((d) => { if (!current()) return; setDashboardData(d); setIsLoading(false); setIsRefreshing(false) })
      .catch((e) => { if (!current()) return; setLoadError(dashboardErrorText(e)); setIsLoading(false); setIsRefreshing(false) })
    return () => controller.abort()
  }, [reloadKey, authEpoch])

  const showToast = useCallback((msg: string) => {
    useToastStore.getState().success(msg)
  }, [])
  const setToastMessage = useCallback((msg: string | null) => {
    if (msg) useToastStore.getState().success(msg)
    else useToastStore.getState().dismiss()
  }, [])
  const handleRefresh = () => { setIsRefreshing(true); setReloadKey((k) => k + 1) }
  const resetFilters = () => { setSelectedProject('ALL') }

  return {
    dashboardData,
    isLoading,
    loadError,
    selectedProject,
    setSelectedProject,
    isRefreshing,
    toastMessage: null as string | null,
    setToastMessage,
    showToast,
    handleRefresh,
    resetFilters,
  }
}
