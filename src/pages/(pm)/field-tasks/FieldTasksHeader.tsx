import React from 'react'
import { PageHeader } from '../../../components/ui/PageHeader'
import type { FieldTask } from '../../../types/domain'

export interface FieldTasksHeaderProps {
  isSupervisor: boolean
  fieldTasks: FieldTask[]
  taskPageReady: boolean
}

export const FieldTasksHeader: React.FC<FieldTasksHeaderProps> = ({
  isSupervisor,
}) => {
  const pageTitle = isSupervisor ? 'Nghiệm thu hiện trường' : 'Nhiệm vụ & Đo đạc hiện trường'

  return (
    <div className="space-y-4">
      <PageHeader title={pageTitle} />
    </div>
  )
}
export default FieldTasksHeader
