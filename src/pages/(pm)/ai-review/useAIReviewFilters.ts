import { useState, useMemo, useEffect } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '../../../store/authStore'
import { TriageCase, ViewSourceMode, ActiveTabFilter } from './types'

export interface UseAIReviewFiltersProps {
  cases: TriageCase[]
  citizenOnly: boolean
}

export const useAIReviewFilters = ({ cases, citizenOnly }: UseAIReviewFiltersProps) => {
  const [searchParams, setSearchParams] = useSearchParams()
  const { state } = useLocation()
  const userId = useAuthStore(store => store.user?.id)
  const saved = state?.caseInboxFilters?.userId === userId ? state?.caseInboxFilters : undefined
  const sourceParam = searchParams.get('source')

  // Chế độ xem: Hộp thư tiếp nhận tích hợp toàn diện
  const [viewSourceMode, setViewSourceMode] = useState<ViewSourceMode>('ALL')

  // Tabs & filters
  const [activeTab, setActiveTab] = useState<ActiveTabFilter>(saved?.activeTab ?? 'ALL')
  const [sourceFilter, setSourceFilter] = useState<string>(saved?.sourceFilter ?? 'ALL')
  const [projectFilter, setProjectFilter] = useState<string>(saved?.projectFilter ?? 'ALL')
  const [priorityFilter, setPriorityFilter] = useState<string>(saved?.priorityFilter ?? 'ALL')
  const [lineTypeFilter, setLineTypeFilter] = useState<string>(saved?.lineTypeFilter ?? 'ALL')
  const [searchQuery, setSearchQuery] = useState<string>(saved?.searchQuery ?? '')

  useEffect(() => {
    if (!userId || searchParams.has('caseId')) return
    const filters = { userId, activeTab, sourceFilter, projectFilter, priorityFilter, lineTypeFilter, searchQuery }
    if (Object.entries(filters).every(([key, value]) => saved?.[key] === value)) return
    setSearchParams(searchParams, { replace: true, state: { ...state, caseInboxFilters: filters } })
  }, [userId, activeTab, sourceFilter, projectFilter, priorityFilter, lineTypeFilter, searchQuery, searchParams, setSearchParams, saved, state])

  useEffect(() => {
    if (citizenOnly) return
    if (sourceParam === 'drone') {
      setSourceFilter('DRONE_AI')
    } else if (sourceParam === 'citizen') {
      setSourceFilter('CITIZEN')
    } else if (sourceParam === 'patrol' || sourceParam === 'field') {
      setSourceFilter('PATROL')
    }
  }, [sourceParam, citizenOnly])

  // Chuyển chế độ xem: tự động reset bộ lọc để không bao giờ bị lọc chéo ra 0 bản ghi
  const handleSetViewSourceMode = (mode: ViewSourceMode) => {
    setViewSourceMode(mode)
    setSourceFilter('ALL')
    setLineTypeFilter('ALL')
    setActiveTab('ALL')
  }

  const visibleCases = cases

  // Filtered cases
  const filteredCases = useMemo(() => {
    return visibleCases.filter((c) => {
      // 1. Tab filter
      if (activeTab === 'PENDING' && c.status !== 'PENDING') return false
      if (activeTab === 'MERGED' && c.status !== 'MERGED') return false
      if (activeTab === 'NEED_SURVEY' && c.status !== 'NEED_SURVEY' && c.status !== 'AWAITING_EVIDENCE') return false
      if (activeTab === 'CRITICAL' && c.severity !== 'CRITICAL') return false

      if (projectFilter === 'UNASSIGNED' && c.project_id) return false
      if (projectFilter === 'ASSIGNED' && !c.project_id) return false

      // 3. Dropdown filters: Nguồn tiếp nhận
      if (!citizenOnly && sourceFilter !== 'ALL' && c.source !== sourceFilter) return false

      // 4. Lọc theo phạm vi tuyến (Trục chính vs Tuyến nhánh theo PM-05)
      if (lineTypeFilter === 'MAIN_LINE' && c.stationing.includes('Nhánh')) return false
      if (lineTypeFilter === 'BRANCH_LINE' && !c.stationing.includes('Nhánh')) return false

      // 5. Dự án & Ưu tiên
      if (!['ALL', 'UNASSIGNED', 'ASSIGNED'].includes(projectFilter) && c.project_name !== projectFilter && c.project_id !== projectFilter) return false
      if (priorityFilter !== 'ALL' && c.severity !== priorityFilter) return false

      // 6. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        return (
          c.code.toLowerCase().includes(q) ||
          c.id.toLowerCase() === q ||
          c.defect_title.toLowerCase().includes(q) ||
          c.stationing.toLowerCase().includes(q) ||
          c.project_name.toLowerCase().includes(q) ||
          (c.reporter_name && c.reporter_name.toLowerCase().includes(q)) ||
          (c.reporter_phone && c.reporter_phone.toLowerCase().includes(q)) ||
          (c.description && c.description.toLowerCase().includes(q))
        )
      }
      return true
    })
  }, [visibleCases, viewSourceMode, activeTab, sourceFilter, citizenOnly, lineTypeFilter, projectFilter, priorityFilter, searchQuery])

  // Count stats
  const pendingCount = visibleCases.filter((c) => c.status === 'PENDING').length
  const criticalCount = visibleCases.filter((c) => c.severity === 'CRITICAL').length
  const mergedCount = visibleCases.filter((c) => c.status === 'MERGED').length
  const surveyCount = visibleCases.filter((c) => (c.status === 'NEED_SURVEY' || c.status === 'AWAITING_EVIDENCE')).length

  const citizenCount = visibleCases.filter((c) => citizenOnly || c.source === 'CITIZEN' || c.source === 'PATROL').length
  const unassignedCitizenCount = visibleCases.filter(
    (c) => (citizenOnly || c.source === 'CITIZEN' || c.source === 'PATROL') && (!c.project_id || c.project_id === '')
  ).length
  const droneAICount = visibleCases.filter((c) => c.source === 'DRONE_AI').length

  return {
    visibleCases,
    viewSourceMode,
    handleSetViewSourceMode,
    activeTab,
    setActiveTab,
    sourceFilter,
    setSourceFilter,
    lineTypeFilter,
    setLineTypeFilter,
    projectFilter,
    setProjectFilter,
    priorityFilter,
    setPriorityFilter,
    searchQuery,
    setSearchQuery,
    filteredCases,
    pendingCount,
    criticalCount,
    mergedCount,
    surveyCount,
    citizenCount,
    unassignedCitizenCount,
    droneAICount
  }
}
