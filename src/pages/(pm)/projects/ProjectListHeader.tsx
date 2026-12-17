import { FolderPlus, Map } from 'lucide-react'
import { Button } from '@/components/arc/button/button'

interface ProjectListHeaderProps {
  isSupervisor: boolean
  showMap: boolean
  onOpenCreateModal: () => void
}

export function ProjectListHeader({ isSupervisor, showMap, onOpenCreateModal }: ProjectListHeaderProps) {
  return (
    <header className="page-head">
      <h1>Danh mục dự án</h1>
      <div className="office-line">
        {showMap && <a className="rg-btn" href="#catalog-project-map">
          <Map size={16} aria-hidden="true" /> Xem trên bản đồ
        </a>}
        {isSupervisor && <Button type="button" variant="primary" size="sm" onClick={onOpenCreateModal}>
          <FolderPlus size={16} aria-hidden="true" /> Thêm mới dự án
        </Button>}
      </div>
    </header>
  )
}
