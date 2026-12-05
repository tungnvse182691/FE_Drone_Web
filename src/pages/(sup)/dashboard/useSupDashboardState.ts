import { useState, useEffect } from 'react'
import { useAuthStore } from '../../../store/authStore'
import { supDashboardService, dashboardErrorText, type SupDashboardData } from '../../../api/services/supDashboardService'

/** Dashboard Giám sát: chỉ dữ liệu BE (GET /projects, /projects/overviews, /reports/summary|timeline). Không có API danh mục rủi ro/bản đồ nên không dựng. */
export function useSupDashboardState() {
  const authEpoch = useAuthStore(state => state.authEpoch)
  const [dashboardData, setDashboardData] = useState<SupDashboardData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedProject, setSelectedProject] = useState('ALL')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && useAuthStore.getState().authEpoch === authEpoch
    setIsLoading(true)
    setDashboardData(null)
    setLoadError(null)
    supDashboardService
      .load(controller.signal, data => { if (current()) setDashboardData(data) }, reloadKey > 0)
      .then((d) => { if (!current()) return; setDashboardData(d); setIsLoading(false); setIsRefreshing(false) })
      .catch((e) => { if (!current()) return; setLoadError(dashboardErrorText(e)); setIsLoading(false); setIsRefreshing(false) })
    return () => controller.abort()
  }, [reloadKey, authEpoch])

  const showToast = (msg: string) => { setToastMessage(msg); setTimeout(() => setToastMessage(null), 3500) }
  const handleRefresh = () => { setIsRefreshing(true); setReloadKey((k) => k + 1) }
  const resetFilters = () => { setSelectedProject('ALL') }

  return { dashboardData, isLoading, loadError, selectedProject, setSelectedProject, isRefreshing, toastMessage, setToastMessage, showToast, handleRefresh, resetFilters }
}
