import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { DashboardShell } from '@/components/v2/DashboardShell'
import { useAuthStore } from '@/store/authStore'

export function DispatchShell({ children }: { children: ReactNode }) {
  const user = useAuthStore(state => state.user)
  const name = user?.full_name?.trim() || user?.email?.split('@')[0] || 'Giám sát'
  const initials = name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('vi')

  return (
    <DashboardShell navigationLabel="Điều hướng giám sát"
      navigation={options => <Sidebar dispatch {...options} />}
      header={<>
        <h1 className="rg-v2-dispatch-heading">Điều phối phản ánh</h1>
        <Link className="rg-v2-account" to="/sup/profile" aria-label={`Tài khoản ${name}`}>
          <span className="rg-v2-avatar" aria-hidden="true">{initials}</span>
          <span className="rg-v2-account-copy"><strong>{name}</strong><small>Giám sát</small></span>
        </Link>
      </>}>
      {children}
    </DashboardShell>
  )
}
