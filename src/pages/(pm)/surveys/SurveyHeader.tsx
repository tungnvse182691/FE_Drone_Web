import React from 'react'
import { PlusCircle } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageHeader } from '../../../components/ui/PageHeader'

interface SurveyHeaderProps {
  basePath: string
  isSupervisor: boolean
  onNavigate: (path: string) => void
}

export const SurveyHeader: React.FC<SurveyHeaderProps> = ({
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
          ? 'Giám sát các đợt bay khảo sát Drone'
          : 'Kế hoạch & yêu cầu bay khảo sát Drone'
      }
      subtitle={
        isSupervisor
          ? 'Theo dõi hồ sơ bay và kết quả AI theo phạm vi được phép.'
          : 'Quản lý hồ sơ bay và thẩm định AI theo phạm vi dự án.'
      }
      actions={
        !isSupervisor ? (
          <ArcButton variant="primary" size="sm" onClick={() => onNavigate('/pm/surveys/create')}>
            <PlusCircle className="w-4 h-4" />
            <span>Tạo yêu cầu bay</span>
          </ArcButton>
        ) : undefined
      }
    />
  )
}
