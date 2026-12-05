import React, { useEffect, useMemo } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useNavigate } from 'react-router-dom'
import { CommandPalette, type CommandItem } from '@/components/arc/command-palette/command-palette'
import { useAuthStore } from '../../store/authStore'
import { useThemeStore } from '../../store/themeStore'
import { useSidebar } from '../ui/sidebar'
import { getAuthorizedCommands, type CommandSpec } from '../../config/navigation'

export interface CommandPaletteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const CommandPaletteDialog: React.FC<CommandPaletteDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const user = useAuthStore((s) => s.user)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)
  const { toggleSidebar } = useSidebar()
  const navigate = useNavigate()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        event.stopPropagation()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [open, onOpenChange])

  const commandSpecs = useMemo(
    () => getAuthorizedCommands(user?.role),
    [user?.role],
  )

  const commandMap = useMemo(() => {
    const map = new Map<string, CommandSpec>()
    commandSpecs.forEach((spec) => map.set(spec.id, spec))
    return map
  }, [commandSpecs])

  const paletteItems: CommandItem[] = useMemo(
    () =>
      commandSpecs.map((spec) => {
        const Icon = spec.icon
        return {
          id: spec.id,
          label: spec.label,
          description: spec.description,
          group: spec.group,
          keywords: spec.keywords,
          shortcut: spec.shortcut,
          icon: <Icon className="h-4 w-4 shrink-0" />,
        }
      }),
    [commandSpecs],
  )

  const handleSelect = (item: CommandItem) => {
    const spec = commandMap.get(item.id)
    if (!spec) return
    onOpenChange(false)
    if (spec.path) {
      navigate(spec.path)
      return
    }
    if (spec.action === 'toggle-theme') {
      toggleTheme()
      return
    }
    if (spec.action === 'toggle-sidebar') {
      toggleSidebar()
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm transition-opacity" />
        <Dialog.Content className="fixed left-1/2 top-[min(14vh,7rem)] z-[81] w-[calc(100vw-2rem)] max-w-[600px] -translate-x-1/2 outline-none">
          <Dialog.Title className="sr-only">Tìm nhanh chức năng RoadGuard</Dialog.Title>
          <Dialog.Description className="sr-only">
            Điều hướng nhanh đến các màn hình và tiện ích theo đúng quyền vai trò hiện tại.
          </Dialog.Description>
          <div className="rg-holo-surface rounded-[var(--radius-panel)] p-0">
            <CommandPalette
              items={paletteItems}
              autoFocus
              placeholder="Tìm màn hình, báo cáo, tác vụ (Ctrl+K)..."
              label="Bảng lệnh điều hướng RoadGuard"
              onSelect={handleSelect}
              onClose={() => onOpenChange(false)}
            />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
