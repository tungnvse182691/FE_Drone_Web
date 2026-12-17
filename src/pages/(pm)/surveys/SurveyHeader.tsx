import React from 'react'
import { PlusCircle } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageHeader } from '../../../components/ui/PageHeader'

interface SurveyHeaderProps {
  basePath: string
  isSupervisor: boolean
  onNavigate: (path: string) => void
  flightAction?: React.ReactNode
}

export const SurveyHeader: React.FC<SurveyHeaderProps> = ({
  basePath,
  isSupervisor,
  onNavigate,
  flightAction,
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
          <>
            {flightAction}
            <ArcButton variant="primary" size="sm" onClick={() => onNavigate('/pm/surveys/create')}>
              <PlusCircle className="w-4 h-4" />
              <span>Tạo yêu cầu bay</span>
            </ArcButton>
          </>
        ) : undefined
      }
    />
  )
}
