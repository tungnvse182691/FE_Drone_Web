import React from 'react'
import { PlusCircle } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageHeader } from '../../../components/ui/PageHeader'

interface SurveyHeaderProps {
  projectId: string
  basePath: string
  isSupervisor: boolean
  onNavigate: (path: string) => void
}

export const SurveyHeader: React.FC<SurveyHeaderProps> = ({
  projectId,
  basePath,
  isSupervisor,
  onNavigate,
}) => {
  return (
    <PageHeader
      breadcrumbs={[
        { label: 'Tổng quan', onClick: () => onNavigate(`${basePath}/dashboard`) },
        { label: isSupervisor ? 'Giám sát Drone & AI' : 'Khảo sát Drone & AI' },
      ]}
      title={
        isSupervisor
          ? 'Giám sát khảo sát Drone'
          : 'Kế hoạch và nhiệm vụ khảo sát'
      }
      actions={
        !isSupervisor ? (
          <ArcButton variant="primary" size="sm" onClick={() => onNavigate('/pm/surveys/create' + (projectId && projectId !== 'ALL' ? '?' + new URLSearchParams({ project: projectId }) : ''))}>
            <PlusCircle className="w-4 h-4" />
            <span>Tạo yêu cầu bay</span>
          </ArcButton>
        ) : undefined
      }
    />
  )
}
