import { useEffect, useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { PanelButton, PanelShell } from '../../components/ui/PanelKit'
import { ObligationTransferPanel } from './repair-proposals/ObligationTransferPanel'
import { ResponsibilityItemPanel } from './repair-proposals/ResponsibilityItemPanel'
import type { ProjectChoice } from './repair-proposals/ProjectSelect'
import { useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { useAuthStore } from '../../store/authStore'
import { selectPm12Session } from '../../api/pm12'
import { RepairQueue } from '../../features/repairs-v2/RepairQueue'
import { PmRepairWorkspace } from './repair-proposals/PmRepairWorkspace'
import { CaseNavigationGuard } from './ai-review/CaseNavigationGuard'
import { PermissionDeniedState } from '../../components/ui/StateBlocks'

export type { ProposalWorkPackage, UnassignedDefectItem, RouteSegmentOption, RouteOption } from './repair-proposals/types'

export function RepairProposals() {
  const [params] = useSearchParams()
  const session = useAuthStore(useShallow(selectPm12Session))
  const catalog = useQuery(projectCatalogQuery(session?.[0] ?? 0, session?.[1], session?.[2]))
  const transfer = catalog.data && !params.get('repairPackageId') ? <RepairTransferSection key={params.get('projectId')} projects={catalog.data} initialProjectId={params.get('projectId') ?? undefined} /> : null
  if (!session) return <PermissionDeniedState />
  const key = session.join(':')
  if (session[2] === 'SUPERVISOR') return <><RepairQueue key={key} session={session} view="approval" />{transfer}</>
  return <CaseNavigationGuard recordParameter="repairPackageId">
    {params.get('repairPackageId') ? <PmRepairWorkspace key={key} session={session} />
      : <RepairQueue key={key} session={session} view="packages" />}
    {transfer}
  </CaseNavigationGuard>
}

const transferTabs = [
  { id: 'transfer', label: 'Chuyển giao nghĩa vụ', Panel: ObligationTransferPanel },
  { id: 'received', label: 'Hồ sơ nhận chuyển', Panel: ResponsibilityItemPanel },
] as const

function RepairTransferSection({ projects, initialProjectId }: { projects: ProjectChoice[]; initialProjectId?: string }) {
  const sectionId = useId()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<(typeof transferTabs)[number]['id']>('transfer')
  const [tabProjects, setTabProjects] = useState<Partial<Record<typeof tab, ProjectChoice[]>>>({})

  // Keep visited panels mounted so switching tabs preserves form input and pending transfers.
  useEffect(() => {
    if (open) setTabProjects(previous => previous[tab] === projects ? previous : { ...previous, [tab]: projects })
  }, [open, projects, tab])

  return <PanelShell icon="swap_horiz" title="Chuyển giao nghĩa vụ sửa chữa"
    className={open ? '' : '[&>.rg-panel-head]:border-b-0 [&>.rg-panel-head]:pb-0'}
    actions={<PanelButton aria-expanded={open} aria-controls={sectionId} onClick={() => setOpen(current => !current)}>
      {open ? 'Thu gọn' : 'Mở rộng'}
    </PanelButton>}>
    <div id={sectionId} hidden={!open}>
      <div role="tablist" aria-label="Chuyển giao nghĩa vụ sửa chữa" className="mb-3 flex flex-wrap gap-x-5 border-b border-[var(--line)]"
        onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          const next = event.key === 'Home' ? 'transfer' : event.key === 'End' ? 'received' : tab === 'transfer' ? 'received' : 'transfer'
          setTab(next)
          event.currentTarget.querySelector<HTMLButtonElement>(`[data-transfer-tab="${next}"]`)?.focus()
        }}>
        {transferTabs.map(({ id, label }) => <button key={id} type="button" role="tab" id={`${sectionId}-${id}-tab`}
          data-transfer-tab={id} aria-controls={`${sectionId}-${id}`} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1}
          onClick={() => setTab(id)} className={`border-b-2 px-1 py-2 text-sm font-semibold transition-colors cursor-pointer ${tab === id ? 'border-[var(--brand)] text-[var(--ink)]' : 'border-transparent text-[var(--muted)] hover:text-[var(--ink)]'}`}>
          {label}
        </button>)}
      </div>
      {transferTabs.map(({ id, Panel }) => <div key={id} id={`${sectionId}-${id}`} role="tabpanel"
        aria-labelledby={`${sectionId}-${id}-tab`} hidden={tab !== id}>
        {tabProjects[id] && <Panel projects={tabProjects[id]} initialProjectId={initialProjectId} />}
      </div>)}
    </div>
  </PanelShell>
}
