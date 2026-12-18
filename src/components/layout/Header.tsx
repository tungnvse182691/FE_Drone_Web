import type { ReactNode } from 'react'
import { Search } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { NotificationBell } from './NotificationBell'

interface HeaderProps {
  projectPicker: ReactNode
  onOpenCommandPalette: () => void
}

export function Header({ projectPicker, onOpenCommandPalette }: HeaderProps) {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const basePath = user?.role === RoleCode.SUPERVISOR ? '/sup' : '/pm'
  return (
    <div className="roadguard-reference rg-office-header">
      {projectPicker}
      <div className="rg-office-tools">
        <button
          type="button"
          id="find"
          onClick={onOpenCommandPalette}
          aria-label="Tìm nhanh"
          title="Tìm nhanh (Ctrl+K)"
          className="rg-office-control rg-office-find"
        >
          <Search aria-hidden="true" />
          <span>Tìm nhanh</span>
          <kbd aria-hidden="true">Ctrl K</kbd>
        </button>
        <NotificationBell
          key={JSON.stringify([authEpoch, user?.id, user?.role])}
          inboxPath={`${basePath}/notifications`}
        />
      </div>
    </div>
  )
}
